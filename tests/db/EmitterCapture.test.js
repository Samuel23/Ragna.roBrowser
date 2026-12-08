import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { createEffectToolScript } from 'Renderer/Effects/RagEffect/EffectTool.js';
import {
	bindEngine,
	cameraView,
	g_renderer,
	pendingResources,
	setCameraAngles,
	setRandSource,
	setUpdateTick,
	vec3,
	viewport
} from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { clearQueues } from 'Renderer/Effects/RagEffect/PrimRenderQueue.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { compareTriangle, fetchFile } from './EffectCaptureCompare.js';

// Replays captures of a map's EffectTool effects (EffectCapture: effect_capture/e<k>.jsonl): the map's emitter,
// animated emitter, magic floor and evil's paw records spawned as CWorld::LoadMapEffects does, configured by the
// map's own EffectTool script (run here in Lua 5.1, as the game runs it), then every CEffect::Update and
// UpdateVisibility of each, compared quad by quad with what the game submitted.
//
//   RAGEFFECT_CAPTURE_DIR  folder of the captures (skipped when missing)
//   RAGEFFECT_FRAMES       game frames compared (default 600)
//   RAGEFFECT_ONLY         comma-separated capture numbers (k of e<k>)
//   RAGEFFECT_OWN_ORDER    1: keep the port's particle order (as in the game, where the client's heap
//                          addresses are unknown) instead of the game's

const DIR = process.env.RAGEFFECT_CAPTURE_DIR || 'D:/rodecomp_ownclient/effect_capture';
const REPORT_DIR = process.env.RAGEFFECT_REPORT_DIR || `${DIR}_reports`;
const FRAMES = Number(process.env.RAGEFFECT_FRAMES || 600);
const ONLY = process.env.RAGEFFECT_ONLY ? process.env.RAGEFFECT_ONLY.split(',').map(Number) : null;
const OWN_ORDER = process.env.RAGEFFECT_OWN_ORDER === '1';
const WASM = path.resolve('src/Vendors/liblua5.1.wasm');
/** 0xFF00FF00: the colour of EffectCapture's Outline */
const OUTLINE_DIFFUSE = 0xff00ff00;

const captures = fs.existsSync(DIR)
	? fs
			.readdirSync(DIR)
			.filter(name => /^e\d+\.jsonl$/.test(name))
			.map(name => Number(name.slice(1, -6)))
			.filter(k => !ONLY || ONLY.includes(k))
	: [];

/** a capture's lines, read in chunks: a capture of a whole map can be larger than a string can hold */
function* captureLines(file) {
	const fd = fs.openSync(file, 'r');
	const buffer = Buffer.alloc(16 * 1024 * 1024);
	let rest = '';
	try {
		for (;;) {
			const read = fs.readSync(fd, buffer, 0, buffer.length, null);
			if (!read) {
				break;
			}
			const lines = (rest + buffer.toString('latin1', 0, read)).split('\n');
			rest = lines.pop();
			yield* lines;
		}
		if (rest) {
			yield rest;
		}
	} finally {
		fs.closeSync(fd);
	}
}

function readCapture(k) {
	const lines = captureLines(path.join(DIR, `e${k}.jsonl`));
	const steps = [];
	const spawns = [];
	const particles = new Map();
	let launch = null;
	let step = null;
	let frames = 0;
	for (const line of lines) {
		if (!line) {
			continue;
		}
		let event;
		try {
			event = JSON.parse(line.replace(/\\/g, '/'));
		} catch (error) {
			break;
		}
		switch (event.e) {
			case 'launch':
				launch = event;
				step = { kind: 'launch', rands: [], cmds: [], frame: 0 };
				steps.push(step);
				break;
			case 'spawn':
				spawns.push(event);
				break;
			case 'particles':
				particles.set(event.obj, event.addr);
				break;
			case 'proc_begin':
				step = { kind: 'proc', obj: event.obj, view: event.view, cam: event.cam, player: event.player, tick: event.tick, rands: [], cmds: [], frame: frames };
				steps.push(step);
				break;
			case 'proc':
				step.effectFrame = event.frame;
				step.out = event.out;
				break;
			case 'render':
				step = { kind: 'render', obj: event.obj, view: event.view, cam: event.cam, vp: event.vp, tick: event.tick, rands: [], cmds: [], frame: frames };
				steps.push(step);
				break;
			case 'rand':
				step.rands.push(event.v);
				break;
			case 'cmd':
				// EffectCapture's Outline (green, untextured triangles) is not the effect's: captures made before the
				// plugin left it out of the log have it
				if (!event.name && event.v.length === 3 && event.v.every(v => v[4] === OUTLINE_DIFFUSE)) {
					break;
				}
				event.cmd = true;
				step.cmds.push(event);
				break;
			case 'frame':
				frames++;
				break;
		}
		if (frames >= FRAMES) {
			break;
		}
	}
	return { launch, spawns, particles, steps, frames };
}

let scriptPromise = null;
/** one Lua for the captures, as the game has one hotkey script */
function effectToolScript() {
	if (!scriptPromise) {
		scriptPromise = createEffectToolScript(
			async () => {
				const CLua = (await import('Vendors/wasmoon-lua5.1.js')).default;
				const uri = 'data:application/octet-stream;base64,' + fs.readFileSync(WASM).toString('base64');
				return CLua.Lua.create({ customWasmUri: uri });
			},
			file => fetchFile(file).then(buffer => new Uint8Array(buffer), () => null)
		);
	}
	return scriptPromise;
}

async function replay(k) {
	const script = await effectToolScript();
	await replayOnce(k, script, true);
	await Promise.all(pendingResources());
	return replayOnce(k, script, false);
}

async function replayOnce(k, script, dry) {
	const { launch, spawns, particles, steps, frames } = readCapture(k);
	const report = { k, map: launch.map, frames, steps: steps.length, quads: 0, matched: 0, issues: [] };
	const issue = (step, text) => {
		if (report.issues.length < 40) {
			report.issues.push(`frame ${step.frame} ${step.kind}${step.obj ? ' ' + step.obj : ''}: ${text}`);
		}
	};
	await script.load(launch.map);

	let submitted = null;
	const submit = g_renderer.Submit;
	g_renderer.Submit = function (command, flags) {
		if (submitted) {
			const vertices = structuredClone(command.vertices.slice(0, command.vertexCount));
			const { texture, sourceBlend, destinationBlend } = command;
			submitted.push({ triangle: { cmd: true, vertices, texture, sourceBlend, destinationBlend }, flags });
		}
		return submit.call(this, command, flags);
	};
	let rands = [];
	let used = 0;
	setRandSource(() => (used < rands.length ? rands[used++] : (used++, 0)));

	const actor = createEffectActor();
	Object.assign(actor.render.position, { x: launch.actor[0], y: launch.actor[1], z: launch.actor[2] });
	actor.render.angle = launch.angle;
	bindEngine({
		player: actor,
		accountId: 1,
		actorByAid: () => null,
		loadFile: (file, onload, onerror) => fetchFile(file).then(onload, onerror)
	});
	const effects = new Map();
	try {
		const firstRender = steps.find(step => step.kind === 'render');
		if (firstRender) {
			cameraView().values.set(firstRender.view);
			Object.assign(viewport(), firstRender.vp);
			setCameraAngles(firstRender.cam);
		}
		for (const step of steps) {
			rands = step.rands;
			used = 0;
			setUpdateTick(step.tick === undefined ? 1 : step.tick);
			submitted = [];
			if (step.kind === 'launch') {
				// CWorld::LoadMapEffects, then EffectLists::LoadMapEffectScript
				effectLists.ClearIndexed();
				for (const spawn of spawns) {
					const effect = effectLists.Spawn(0, spawn.id, vec3(spawn.pos[0], spawn.pos[1], spawn.pos[2]));
					if (!effect) {
						issue(step, `the port spawned nothing for ${spawn.id}`);
						continue;
					}
					effects.set(spawn.obj, effect);
				}
				script.run(launch.map);
				// the game's particle addresses: its pools hand them out in that order
				for (const [obj, addresses] of OWN_ORDER ? [] : particles) {
					const effect = effects.get(obj);
					if (!effect || effect.particles.length !== addresses.length) {
						issue(step, `${obj}: ${effect ? effect.particles.length : 'no'} particles, the game ${addresses.length}`);
						continue;
					}
					addresses.forEach((address, i) => {
						effect.particles[i].address = address;
					});
					effect.pool.Sort();
				}
			} else {
				const effect = effects.get(step.obj);
				if (!effect) {
					issue(step, 'no such effect');
					continue;
				}
				cameraView().values.set(step.view);
				setCameraAngles(step.cam);
				if (step.kind === 'proc') {
					if (step.player) {
						Object.assign(actor.render.position, { x: step.player[0], y: step.player[1], z: step.player[2] });
					}
					effect.Update(0);
					if (effect.frame !== step.effectFrame || effect.outsideRange !== step.out) {
						issue(step, `frame ${effect.frame} / out ${effect.outsideRange}, the game ${step.effectFrame} / ${step.out}`);
					}
				} else {
					Object.assign(viewport(), step.vp);
					effect.UpdateVisibility();
					clearQueues();
				}
			}
			if (used !== rands.length) {
				issue(step, `drew ${used} rand() values, the game ${rands.length}`);
			}
			report.quads += step.cmds.length;
			if (submitted.length !== step.cmds.length) {
				issue(step, `submitted ${submitted.length} quads, the game ${step.cmds.length}`);
			}
			const count = Math.min(submitted.length, step.cmds.length);
			for (let i = 0; i < count; i++) {
				const problem = compareTriangle(step.cmds[i], submitted[i].triangle, submitted[i].flags);
				if (problem) {
					issue(step, `quad ${i}: ${problem}`);
				} else {
					report.matched++;
				}
			}
		}
	} finally {
		for (const effect of effects.values()) {
			effectLists.Retire(effect);
		}
		effectLists.ClearIndexed();
		g_renderer.Submit = submit;
		setRandSource(null);
		setCameraAngles(null);
		setUpdateTick(1);
		submitted = null;
	}
	if (dry) {
		return report;
	}
	fs.mkdirSync(REPORT_DIR, { recursive: true });
	fs.writeFileSync(path.join(REPORT_DIR, `report-e${k}.json`), JSON.stringify(report, null, '\t'));
	return report;
}

describe.skipIf(!captures.length)('map EffectTool effects against the game (EffectCapture)', () => {
	for (const k of captures) {
		it(`draws the EffectTool effects of capture e${k} as the game does`, { timeout: 600000 }, async context => {
			if (!readCapture(k).launch) {
				context.skip();
			}
			const report = await replay(k);
			expect(report.issues, `${report.map}: ${report.matched}/${report.quads} quads match`).toEqual([]);
		});
	}
});
