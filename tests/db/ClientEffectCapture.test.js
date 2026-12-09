import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import {
	bindEngine,
	cameraView,
	g_renderer,
	imageTexture,
	pendingResources,
	setCameraAngles,
	setRandSource,
	setUpdateTick,
	vec3,
	viewport
} from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { clearQueues } from 'Renderer/Effects/RagEffect/PrimRenderQueue.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { bindSpriteLoader, pendingSprites } from 'Renderer/Effects/RagEffect/SpriteResource.js';
import SPR from 'Loaders/Sprite.js';
import ACT from 'Loaders/Action.js';
import { compareTriangle, fetchFile } from './EffectCaptureCompare.js';

/** the sprites a CSpriteParticle draws (CSmokeEffect), from the remote client's files */
function bindSprites() {
	bindSpriteLoader(
		(file, onload, onerror) =>
			fetchFile(file).then(buffer => {
				if (/\.spr$/i.test(file)) {
					onload(new SPR(buffer).compile());
				} else if (/\.act$/i.test(file)) {
					onload(new ACT(buffer).compile());
				} else {
					onerror();
				}
			}, onerror),
		imageTexture,
		() => {
			throw new Error('raw SPR frames are not used here');
		}
	);
}

// Replays captures of the game's CEffect family (EffectCapture: effect_capture/c<id>.jsonl, the max level auras
// EffectLists spawns) through the port (ClientEffect.js) and compares, call by call, the quads both submit
// (CParticle::Render -> CRenderer::Submit). Each CEffect::Update and UpdateVisibility gets the game's rand()
// values, camera and viewport.
//
//   RAGEFFECT_CAPTURE_DIR  folder of the captures (skipped when missing)
//   RAGEFFECT_FRAMES       game frames compared per effect (default 600)
//   RAGEFFECT_ONLY         comma-separated effect ids

const DIR = process.env.RAGEFFECT_CAPTURE_DIR || 'D:/rodecomp_ownclient/effect_capture';
const REPORT_DIR = process.env.RAGEFFECT_REPORT_DIR || `${DIR}_reports`;
const FRAMES = Number(process.env.RAGEFFECT_FRAMES || 600);
const ONLY = process.env.RAGEFFECT_ONLY ? process.env.RAGEFFECT_ONLY.split(',').map(Number) : null;
/** the capture client's session: FxTest's account, the actor the auras are spawned on */
const AID = 2000002;

const captures = fs.existsSync(DIR)
	? fs
			.readdirSync(DIR)
			.filter(name => /^c\d+\.jsonl$/.test(name))
			.map(name => Number(name.slice(1, -6)))
			.filter(id => !ONLY || ONLY.includes(id))
	: [];

/** what the game wrote, as steps: the spawn, each Update and each UpdateVisibility */
function readCapture(id) {
	const lines = fs.readFileSync(path.join(DIR, `c${id}.jsonl`), 'latin1').split('\n');
	const steps = [];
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
			break; // a client killed while writing leaves a cut last line
		}
		switch (event.e) {
			case 'launch':
				launch = event;
				step = { kind: 'launch', rands: [], cmds: [], frame: 0 };
				steps.push(step);
				break;
			case 'effect':
				launch.obj = event.obj;
				break;
			case 'proc_begin':
				step = { kind: 'proc', view: event.view, cam: event.cam, player: event.player, tick: event.tick, rands: [], cmds: [], frame: frames };
				steps.push(step);
				break;
			case 'proc':
				step.effectFrame = event.frame;
				step.out = event.out;
				break;
			case 'render':
				step = { kind: 'render', view: event.view, cam: event.cam, vp: event.vp, tick: event.tick, rands: [], cmds: [], frame: frames };
				steps.push(step);
				break;
			case 'rand':
				step.rands.push(event.v);
				break;
			case 'cmd':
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
	return { launch, steps, frames };
}

/**
 * The game has its sprites and .str at once; here they load in the background. A dry run asks for
 * them, and the replay runs again once they are in.
 */
async function replay(id) {
	bindSprites();
	await replayOnce(id, true);
	await Promise.all([...pendingResources(), ...pendingSprites()]);
	return replayOnce(id, false);
}

async function replayOnce(id, dry) {
	const { launch, steps, frames } = readCapture(id);
	const report = { id, family: 'CEffect', frames, steps: steps.length, quads: 0, matched: 0, issues: [] };
	const issue = (step, text) => {
		if (report.issues.length < 40) {
			report.issues.push(`frame ${step.frame} ${step.kind}: ${text}`);
		}
	};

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
		accountId: AID,
		actorByAid: aid => (aid === AID ? actor : null),
		loadFile: (file, onload, onerror) => fetchFile(file).then(onload, onerror)
	});
	let effect = null;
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
				effect = effectLists.Spawn(AID, launch.id, vec3(launch.actor[0], launch.actor[1], launch.actor[2]));
				if (!effect) {
					issue(step, 'the port spawned nothing');
					break;
				}
			} else if (step.kind === 'proc') {
				cameraView().values.set(step.view);
				setCameraAngles(step.cam);
				if (step.player) {
					Object.assign(actor.render.position, { x: step.player[0], y: step.player[1], z: step.player[2] });
				}
				effect.Update(AID);
				if (effect.frame !== step.effectFrame || effect.outsideRange !== step.out) {
					issue(step, `frame ${effect.frame} / out ${effect.outsideRange}, the game ${step.effectFrame} / ${step.out}`);
				}
			} else {
				cameraView().values.set(step.view);
				Object.assign(viewport(), step.vp);
				setCameraAngles(step.cam);
				effect.UpdateVisibility();
				clearQueues();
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
		if (effect) {
			effectLists.Retire(effect);
		}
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
	fs.writeFileSync(path.join(REPORT_DIR, `report-c${id}.json`), JSON.stringify(report, null, '\t'));
	return report;
}

describe.skipIf(!captures.length)('CEffect family against the game (EffectCapture)', () => {
	for (const id of captures) {
		it(`draws effect ${id} (CEffect) as the game does`, { timeout: 600000 }, async context => {
			if (!readCapture(id).launch) {
				context.skip();
			}
			const report = await replay(id);
			expect(report.issues, `${report.matched}/${report.quads} quads match`).toEqual([]);
		});
	}
});
