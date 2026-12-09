import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import RagEffect from 'Renderer/Effects/RagEffect/RagEffect.js';
import {
	bindEngine,
	cameraView,
	g_renderer,
	g_texMgr,
	imageTexture,
	pendingResources,
	setCameraAngles,
	setRandSource,
	setUpdateTick,
	viewport
} from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { clearQueues } from 'Renderer/Effects/RagEffect/PrimRenderQueue.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { bindSpriteLoader, pendingSprites } from 'Renderer/Effects/RagEffect/SpriteResource.js';
import SPR from 'Loaders/Sprite.js';
import ACT from 'Loaders/Action.js';
import SkillInfo from 'DB/Skills/SkillInfo.js';
import { compareTriangle, fetchFile, textureKey } from './EffectCaptureCompare.js';

// Replays captures of the game's own effects (rodecomp-plugins' EffectCapture:
// effect_capture/<id>.jsonl) through the converted code and compares, call by
// call, what both submit (CRenderer::SubmitTriangle). Each OnProcess and Render
// gets the rand() values the game drew in it and the game's camera and viewport,
// so the two must submit the same triangles. The game's frames carry g_updateTick
// (0 on a frame between two 60 Hz ticks), which some effects test.
//
//   RAGEFFECT_CAPTURE_DIR  folder of the captures (skipped when missing)
//   RAGEFFECT_REMOTE       remote client the game files come from
//   RAGEFFECT_FRAMES       game frames compared per effect (default 600)
//   RAGEFFECT_ONLY         comma-separated effect ids

const DIR = process.env.RAGEFFECT_CAPTURE_DIR || 'D:/rodecomp_ownclient/effect_capture';
// reports go beside the captures, not among them: the capture watchdog takes a change there for progress
const REPORT_DIR = process.env.RAGEFFECT_REPORT_DIR || `${DIR}_reports`;
const FRAMES = Number(process.env.RAGEFFECT_FRAMES || 600);
const ONLY = process.env.RAGEFFECT_ONLY ? process.env.RAGEFFECT_ONLY.split(',').map(Number) : null;

// <id>.jsonl, and m<id>_<n>.jsonl: the n-th map record launched as CEffectMaker does (its parameters)
const captureId = name => Number(/^m?(\d+)/.exec(name)[1]);
const captures = fs.existsSync(DIR)
	? fs
			.readdirSync(DIR)
			.filter(name => /^(\d+|m\d+_\d+)\.jsonl$/.test(name))
			.map(name => name.slice(0, -6))
			.map(name => (/^\d+$/.test(name) ? Number(name) : name))
			.filter(name => !ONLY || ONLY.includes(captureId(String(name))))
	: [];


function bindLoaders() {
	bindEngine({
		spawnEffect: () => null,
		// the capture client's session: FxTest's account (effects compare an AID kept in deltaPos.y with it)
		accountId: 2000002,
		// as RagEffectEngine: a skill's id name names its icon
		skillName: skill => SkillInfo[skill]?.Name ?? '',
		loadFile: (file, onload, onerror) => fetchFile(file).then(onload, onerror)
	});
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

/** what the game wrote, as steps: the launch, each OnProcess and each Render */
function readCapture(id) {
	// latin1: the game's file names are CP949 bytes, one character each as the port has them
	const lines = fs.readFileSync(path.join(DIR, `${id}.jsonl`), 'latin1').split('\n');
	const steps = [];
	const textures = new Map();
	const types = new Map();
	let launch = null;
	let step = null;
	let frames = 0;
	for (const line of lines) {
		if (!line) {
			continue;
		}
		// texture names have backslashes (effect\ring_blue.tga)
		// the game's printf writes nan/inf, which JSON has no words for: NaN becomes null, inf 1e999
		const text = line
			.replace(/\\/g, '/')
			.replace(/([[,:])-?nan(?=[\],}])/gi, '$1null')
			.replace(/([[,:])(-?)inf(?=[\],}])/gi, '$1$21e999');
		let event;
		try {
			event = JSON.parse(text);
		} catch (error) {
			// a client killed while writing leaves a cut last line
			if (lines.slice(lines.indexOf(line) + 1).every(rest => !rest)) {
				break;
			}
			throw error;
		}
		switch (event.e) {
			case 'launch':
				launch = event;
				step = { kind: 'launch', rands: [], heights: [], cells: [], prims: [], tris: [], frame: 0 };
				steps.push(step);
				break;
			case 'effect':
				launch.obj = event.obj;
				break;
			case 'actor':
				// the actor's body action (data/sprite/....act) and its first cell, as the game loaded them
				launch.act = event.act;
				launch.cell0 = event.cell0;
				break;
			case 'proc_begin':
				step = { kind: 'proc', obj: event.obj, master: event.kind === 'm', view: event.view, cam: event.cam, tick: event.tick, rands: [], heights: [], cells: [], prims: [], tris: [], frame: frames };
				steps.push(step);
				break;
			case 'proc':
				step.ret = event.ret;
				break;
			case 'render':
				step = { kind: 'render', obj: event.obj, view: event.view, cam: event.cam, vp: event.vp, tick: event.tick, rands: [], heights: [], cells: [], prims: [], tris: [], frame: frames };
				steps.push(step);
				break;
			case 'rand':
				step.rands.push(event.v);
				break;
			case 'cellrect':
				// GroundGeometry::CellRectangle as the game answered it (a grid decal's ground cell)
				step.cells.push(event);
				if (!launch.firstCell) {
					launch.firstCell = event;
				}
				break;
			case 'height':
				// C3dAttr::Height as the game answered it (the replay has no map)
				step.heights.push(event);
				break;
			case 'prim':
				step.prims.push(event.obj);
				types.set(event.obj, event.type);
				break;
			case 'cmd': {
				// a command of vertices (CRenderer::Submit: .str animations), in order with the triangles.
				// The game's SubmitTriangle hands each triangle on to Submit: that one is the triangle again.
				const last = step.tris[step.tris.length - 1];
				if (last && !last.cmd && JSON.stringify(last.v) === JSON.stringify(event.v)) {
					break;
				}
				event.cmd = true;
				step.tris.push(event);
				if (!textures.has(textureKey(event.name))) {
					textures.set(textureKey(event.name), [0, 0]);
				}
				break;
			}
			case 'param':
				// CRagEffect::state.param after the launch (left as the heap had it unless the effect sets it)
				launch.param = Array.from(new Float32Array(new Uint32Array(event.bits).buffer));
				break;
			case 'tri':
				step.tris.push(event);
				textures.set(textureKey(event.name), [event.tw, event.th]);
				break;
			case 'frame':
				frames++;
				break;
		}
		if (frames >= FRAMES) {
			break;
		}
	}
	return { launch, steps, textures, types, frames };
}


/** the game's character as the capture gives it: its position, the way it faces, its flags and state */
// the capture character's body, for captures that do not name it: FxTest is a GM, drawn as 인간족/몸통/남/운영자_남 (CP949 bytes).
// Effects read it through GetActRes (EF_BURNING lifts its aura by the first cell's y).
const ACTOR_SPRITE = process.env.RAGEFFECT_ACTOR_SPRITE ?? '\xc0\xce\xb0\xa3\xc1\xb7/\xb8\xf6\xc5\xeb/\xb3\xb2/\xbf\xee\xbf\xb5\xc0\xda_\xb3\xb2';

function placeActor(actor, launch) {
	const sprite = launch.act ? launch.act.replace(/^(data\/)?sprite\//i, '').replace(/\.act$/i, '') : ACTOR_SPRITE;
	if (sprite) {
		actor.SetSprAct(sprite + '.spr', sprite + '.act');
	}
	Object.assign(actor.render.position, { x: launch.actor[0], y: launch.actor[1], z: launch.actor[2] });
	// the game launches on its player (scene->player): weather effects follow it
	bindEngine({ player: actor });
	actor.render.angle = launch.angle !== undefined ? launch.angle : Number(process.env.RAGEFFECT_ACTOR_ANGLE || 0);
	if (launch.flags !== undefined) {
		actor.render.flags = launch.flags;
	}
	if (launch.state !== undefined) {
		actor.render.state = launch.state;
	}
}

/** loads what the effect needs (textures, sprites, .str), as the game has them before it draws */
async function preload(launch, steps) {
	// the game's rand() values, so the dry run picks the same resources (Bubble%d.str)
	const rands = steps.flatMap(step => step.rands);
	let used = 0;
	setRandSource(() => (used < rands.length ? rands[used++] : 0));
	const actor = createEffectActor();
	placeActor(actor, launch);
	const effect = new RagEffect(actor, launch.id, { x: 0, y: 0, z: 0 });
	for (let i = 0; i < 400; i++) {
		const pending = [...pendingResources(), ...pendingSprites()];
		if (pending.length) {
			await Promise.all(pending);
		}
		if (!effect.tick()) {
			break;
		}
		effect.draw();
		clearQueues();
	}
	await Promise.all([...pendingResources(), ...pendingSprites()]);
	setRandSource(null);
}

async function replay(id) {
	const { launch, steps, textures, types, frames } = readCapture(id);
	await preload(launch, steps);
	if (launch.cell0) {
		// the replay actor must have the game actor's body: effects read its first cell
		const actor = createEffectActor();
		placeActor(actor, launch);
		actor.GetActRes();
		await Promise.all(pendingSprites());
		const cell = actor.GetActRes().Frame(0, 0).Cell(0);
		expect(cell ? [cell.x, cell.y] : [0, 0], `body ${launch.act}`).toEqual(launch.cell0);
	}
	for (const [name, [width, height]] of textures) {
		const handle = g_texMgr.Load(name.replace(/\//g, '\\'));
		if (handle && !handle.width) {
			handle.width = width;
			handle.height = height;
		}
	}

	const report = { id: launch.id, capture: id, frames, steps: steps.length, triangles: 0, matched: 0, issues: [] };
	const issue = (step, text) => {
		if (report.issues.length < 40) {
			report.issues.push(`frame ${step.frame} ${step.kind} ${step.obj || ''}${types.has(step.obj) ? ' (PP ' + types.get(step.obj) + ')' : ''}: ${text}`);
		}
	};

	// what the converted code submits, as CRenderer::SubmitTriangle gets it
	let submitted = null;
	const submitTriangle = g_renderer.SubmitTriangle;
	g_renderer.SubmitTriangle = function (triangle, flags) {
		if (submitted) {
			submitted.push({ triangle: structuredClone(triangle), flags });
		}
		return submitTriangle.call(this, triangle, flags);
	};
	const submitCommand = g_renderer.Submit;
	g_renderer.Submit = function (command, flags) {
		// captures from before the plugin logged commands (no param event) have none to compare
		if (submitted && launch.param) {
			const vertices = structuredClone(command.vertices.slice(0, command.vertexCount));
			const { texture, sourceBlend, destinationBlend } = command;
			submitted.push({ triangle: { cmd: true, vertices, texture, sourceBlend, destinationBlend }, flags });
		}
		return submitCommand.call(this, command, flags);
	};

	// primitives in the order they are made, to match the game's
	const made = [];
	const launchPrim = RagEffect.prototype.LaunchEffectPrim;
	RagEffect.prototype.LaunchEffectPrim = function (...args) {
		const prim = launchPrim.apply(this, args);
		if (prim) {
			made.push(prim);
		}
		return prim;
	};

	const objects = new Map();
	const gamePrims = [];
	let effect = null;
	let rands = null;
	let used = 0;
	setRandSource(() => (used < rands.length ? rands[used++] : (used++, 0)));
	let heights = [];
	let heightsUsed = 0;
	let cells = [];
	let cellsUsed = 0;
	bindEngine({
		terrainHeight: () => (heightsUsed < heights.length ? heights[heightsUsed++].v : 0),
		// the game's cells, in its order: the port must ask for the same ones
		cellRectangle(column, row, out) {
			const cell = cells[cellsUsed++];
			if (!cell || cell.c !== column || cell.r !== row) {
				cellMisses.push(`${column},${row} != ${cell ? `${cell.c},${cell.r}` : 'none'}`);
				return false;
			}
			out.set(cell.v);
			return cell.ok === 1;
		},
		// the game's map is centred: its first decal cell is WorldCell(actor) - 3
		terrainOrigin: () =>
			launch.firstCell
				? [launch.firstCell.c + 3 - Math.floor(launch.actor[0] / 5), launch.firstCell.r + 3 - Math.floor(launch.actor[2] / 5)]
				: [0, 0]
	});
	const cellMisses = [];

	try {
		const actor = createEffectActor();
		placeActor(actor, launch);
		// the camera of the game's first frame: what an effect projects before it first draws (tlvertX)
		const firstRender = steps.find(step => step.kind === 'render');
		if (firstRender) {
			cameraView().values.set(firstRender.view);
			Object.assign(viewport(), firstRender.vp);
			setCameraAngles(firstRender.cam || null);
		}
		// the frame whose master process set the camera's angles
		let camFrame = -1;
		for (const step of steps) {
			rands = step.rands;
			used = 0;
			heights = step.heights;
			heightsUsed = 0;
			cells = step.cells;
			cellsUsed = 0;
			// the 60 Hz ticks the game's frame advanced (CGameMode::OnUpdate): 0 on a frame between ticks
			setUpdateTick(step.tick === undefined ? 1 : step.tick);
			submitted = [];
			if (step.kind === 'launch') {
				effect = new RagEffect(actor, launch.id, { x: launch.delta[0], y: launch.delta[1], z: launch.delta[2] });
				if (launch.param) {
					effect.state.param.splice(0, 4, ...launch.param.map(Math.fround));
				}
				objects.set(launch.obj, effect);
			} else if (step.kind === 'proc') {
				const object = objects.get(step.obj);
				if (!object) {
					issue(step, 'no such object in the port');
					continue;
				}
				// the camera as the effect processed (newer captures): between the two ticks of one frame a
				// screen quake moves it to a view no render logs
				if (step.view) {
					cameraView().values.set(step.view);
				}
				if (step.cam) {
					setCameraAngles(step.cam);
					camFrame = step.frame;
				}
				let result;
				if (step.master) {
					result = !!object.OnProcess();
					if (!result) {
						object.alive = false;
						for (const prim of object.state.primList) {
							prim.HandleMasterMessage(null, 0x18, 0, 0, 0, 0, 0, 0, 0);
						}
					}
				} else {
					result = object.onProcess();
				}
				if (process.env.RAGEFFECT_TRACE_OBJ === step.obj) {
					report.trace = report.trace || [];
					report.trace.push([step.frame, step.tick, step.rands.join('/'), object.state.slots.slice(0, 4).map(slot => slot.vectors.map(v => [v.x, v.y, v.z]))]);
				}
				if (Number(result) !== step.ret) {
					issue(step, `OnProcess returned ${Number(result)}, the game ${step.ret}`);
				}
			} else {
				const object = objects.get(step.obj);
				if (!object) {
					issue(step, 'no such object in the port');
					continue;
				}
				cameraView().values.set(step.view);
				Object.assign(viewport(), step.vp);
				// g_tangent (sprite depth) is the pitch's as CameraSmoothing left it, before the frame's quake
				// shakes the pitch (EF_NPC_EARTHQUAKE): the one the effect processed with. A frame with no
				// such process has the render's.
				if (step.cam && camFrame !== step.frame) {
					setCameraAngles(step.cam);
				}
				if (process.env.RAGEFFECT_DEBUG_OBJ === step.obj && step.frame === Number(process.env.RAGEFFECT_DEBUG_FRAME)) {
					report.debug = {
						slots: JSON.parse(JSON.stringify(object.state.slots.slice(0, 4))),
						position: { ...object.render.position },
						view: step.view
					};
				}
				if (object === effect) {
					effect.Render(cameraView());
				} else {
					object.draw();
				}
				clearQueues();
			}
			// the primitives this step made
			gamePrims.push(...step.prims);
			while (made.length && gamePrims.length) {
				objects.set(gamePrims.shift(), made.shift());
			}
			if (made.length || gamePrims.length) {
				issue(step, `made ${made.length ? made.length + ' more' : gamePrims.length + ' fewer'} primitives than the game`);
				made.length = 0;
				gamePrims.length = 0;
			}
			if (used !== rands.length) {
				issue(step, `drew ${used} rand() values, the game ${rands.length}`);
			}
			// a triangle at a NaN place (the game's uninitialized memory) is dropped by the rasterizer: it draws
			// nothing on either side, so it is left out of both lists
			step.tris = step.tris.filter(t => !t.v.some(v => v[0] === null || v[1] === null));
			submitted = submitted.filter(
				({ triangle }) => !triangle.vertices.some(v => Number.isNaN(v.x) || Number.isNaN(v.y))
			);
			report.triangles += step.tris.length;
			if (submitted.length !== step.tris.length) {
				issue(step, `submitted ${submitted.length} triangles, the game ${step.tris.length}`);
				// the first such step in full, to see which ones differ
				report.dump = report.dump || {
					step: `frame ${step.frame} ${step.kind} ${step.obj}`,
					port: submitted.map(({ triangle }) => triangle.vertices.map(v => [v.x, v.y, v.diffuse >>> 0, v.u, v.v])),
					game: step.tris.map(t => t.v.map(v => [v[0], v[1], v[4], v[6], v[7]]))
				};
			}
			const count = Math.min(submitted.length, step.tris.length);
			for (let i = 0; i < count; i++) {
				const problem = compareTriangle(step.tris[i], submitted[i].triangle, submitted[i].flags);
				if (problem) {
					issue(step, `triangle ${i}: ${problem}`);
				} else {
					report.matched++;
				}
			}
		}
	} finally {
		g_renderer.SubmitTriangle = submitTriangle;
		g_renderer.Submit = submitCommand;
		RagEffect.prototype.LaunchEffectPrim = launchPrim;
		setRandSource(null);
		setCameraAngles(null);
		bindEngine({ terrainHeight: () => 0, cellRectangle: () => false, terrainOrigin: () => [0, 0] });
		setUpdateTick(1);
		submitted = null;
	}
	if (cellMisses.length) {
		report.issues.unshift(`ground cells asked ${cellMisses.slice(0, 5).join('; ')}`);
	}
	fs.writeFileSync(path.join(REPORT_DIR, `report-${id}.json`), JSON.stringify(report, null, '\t'));
	return report;
}

/**
 * Captures the game draws from memory it never set: no port can draw the same, and none needs to (the
 * capture launched a map effect without the parameters its map gives). Skipped, with why.
 */
const UNMATCHABLE = {
	// EF_SPR_LIGHTPRINT3 launched with stack garbage for param: flag1[0] is neither 0 nor 1, and
	// RenderSegmentSprites leaves SpriteQuad.color as the stack had it (0x016abfe8, alpha 1)
	941: 'the game draws an uninitialized SpriteQuad.color'
};

describe.skipIf(!captures.length)('RagEffect against the game (EffectCapture)', () => {
	for (const id of captures) {
		it(`draws effect ${id} as the game does`, { timeout: 600000 }, async context => {
			// a capture the game never got to launch (it crashed, or was stopped, on it) has nothing to compare
			if (!readCapture(id).launch) {
				context.skip();
			}
			if (UNMATCHABLE[captureId(String(id))]) {
				context.skip(UNMATCHABLE[captureId(String(id))]);
			}
			bindLoaders();
			const report = await replay(id);
			expect(report.issues, `${report.matched}/${report.triangles} triangles match`).toEqual([]);
		});
	}
});
