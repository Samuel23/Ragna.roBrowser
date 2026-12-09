import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { bindEngine, g_modeMgr } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import Camera from 'Renderer/Camera.js';
import RagEffect from 'Renderer/Effects/RagEffect/RagEffect.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { bindSpriteLoader } from 'Renderer/Effects/RagEffect/SpriteResource.js';
import SkillUnitQuake from 'Renderer/Effects/SkillUnitQuake.js';
import SkillUnit from 'DB/Skills/SkillUnit.js';
import SU from 'DB/Skills/SkillUnitConst.js';

// CGameMode::SendMsg(MM_QUAKE) (GameMode.cpp) and CView::Start / Apply (CameraShake.cpp)

const MM_QUAKE = 122;

afterEach(() => {
	vi.restoreAllMocks();
	Camera.quakes.length = 0;
});

describe('Camera shake', () => {
	it('starts a quake for MM_QUAKE from the converted effects', () => {
		const durations = [];
		bindEngine({ quake: duration => durations.push(duration) });
		const mode = g_modeMgr.GetGameMode();
		mode.SendMsg(MM_QUAKE, 0, 0, 0, 0); // CAMERA_SHAKE_DEFAULT
		mode.SendMsg(MM_QUAKE, 1, 0, 0, 0); // CAMERA_SHAKE_SHORT
		mode.SendMsg(MM_QUAKE, 800, 0, 0, 0);
		mode.SendMsg(MM_QUAKE, 300, 0, 0, 0); // under 650: the default
		mode.SendMsg(121, 1, 0, 0, 0);
		expect(durations).toEqual([650, 200, 800, 650]);
	});

	it("moves the camera by the client's amplitudes, flipping each frame, and puts it back at the end", () => {
		// rand() % 5 == 2: no jitter
		vi.spyOn(Math, 'random').mockReturnValue(0.5);
		Camera.target = { position: [10, 20, 0] };
		Camera.position[0] = -10;
		Camera.position[1] = -20;
		Camera.angle[0] = 180 - 50;
		Camera.angle[1] = 0;
		Camera.angleFinal[0] = 180 - 50;
		Camera.zoom = Camera.zoomFinal = 100;

		Camera.setQuake(1000, 650);
		Camera.processQuake(999);
		expect(Camera.zoom).toBe(100);

		Camera.processQuake(1000);
		// yaw 0: sideways 1.0 client unit (a fifth of a cell) along x; distance 0.24 (zoom 0.4 per
		// unit); pitch 0.2 degrees
		const first = [Camera.position[0] + 10, Camera.zoom - 100, 130 - Camera.angle[0]];
		expect(Math.abs(first[0])).toBeCloseTo(0.2);
		expect(Math.abs(first[1])).toBeCloseTo(0.096);
		expect(Math.abs(first[2])).toBeCloseTo(0.2);

		Camera.processQuake(1016);
		// the next frame goes back the other way
		expect(Camera.position[0]).toBeCloseTo(-10);
		expect(Camera.zoom).toBeCloseTo(100);
		expect(Camera.angle[0]).toBeCloseTo(130);

		Camera.processQuake(1032);
		Camera.processQuake(1650);
		expect(Camera.position[0]).toBe(-10);
		expect(Camera.zoom).toBe(100);
		expect(Camera.angle[0]).toBe(130);
	});
});

// The effect table's own rows for ids the client shakes through CRagEffect (RagEffect.cpp) or its
// primitives: MM_QUAKE at the client's frames (stateCnt, 60 a second), 650 ms (CAMERA_SHAKE_DEFAULT) or
// 200 ms (CAMERA_SHAKE_SHORT). Read as text: the table imports the renderer.
const table = readFileSync(join(process.cwd(), 'src/DB/Effects/EffectTable.js'), 'utf8').replace(/\r\n/g, '\n');

function row(key) {
	const start = table.indexOf(`\n\t${key}: [`);
	expect(start, `${key} is defined`).toBeGreaterThan(-1);
	const end = table.indexOf('\n\t],', start);
	return table.slice(start, end + 3).trim().replace(/^[^:]+:/, '');
}

/** the shakes a row starts, as [ms after the effect starts, duration] */
function rowShakes(key, startTick = 1000) {
	const shakes = [];
	const added = [];
	const context = {
		Camera: { setQuake: (start, duration) => shakes.push([ms(start - startTick), duration || 650]) },
		SkillUnitQuake: class {
			constructor(start) {
				this.start = start;
			}
		},
		Math
	};
	const entries = vm.runInNewContext(`(${row(key)})`, context);
	for (const entry of entries) {
		if (entry.type === 'FUNC' && /setQuake|SkillUnitQuake/.test(String(entry.func))) {
			// EffectManager.spam: no delays or copies on a shake
			expect(entry.duplicate ?? 1).toBe(1);
			expect(entry.delayStart ?? 0).toBe(0);
			expect(entry.delayOffset ?? 0).toBe(0);
			entry.func.call({ add: effect => added.push(effect) }, { Inst: { startTick }, Init: { ownerEntity: {} } });
		}
	}
	return { shakes, added };
}

/** ms to a thousandth, against the float error of a start tick's sum */
const ms = time => Math.round(time * 1000) / 1000;

const frames = (list, duration = 650) => list.map(frame => [ms((frame * 1000) / 60), duration]);

// sprite files never come in here
bindSpriteLoader(
	() => {},
	() => null,
	() => null
);

/** the converted CRagEffect's shakes, as [ms after it starts, duration] */
function convertedShakes(id) {
	const shakes = [];
	let spawned = [];
	let tick = 0;
	bindEngine({
		spawnEffect(owner, effectId, deltaPos) {
			const effect = new RagEffect(owner || createEffectActor(), effectId, deltaPos);
			spawned.push(effect);
			return effect;
		},
		quake: duration => shakes.push([(tick * 1000) / 60, duration])
	});
	const warn = console.warn;
	console.warn = () => {};
	try {
		const parent = createEffectActor();
		Object.assign(parent.render.position, { x: 100, y: 0, z: 100 });
		const effect = new RagEffect(parent, id);
		for (tick = 0; tick < 400 && effect.tick(); ++tick) {
			spawned = spawned.filter(child => child.tick());
		}
	} finally {
		console.warn = warn;
	}
	return shakes;
}

describe("the effect table's shakes, as the client's", () => {
	// ids whose converted code runs here: its shakes are the client's
	it.each([
		[79], // EF_EARTHSPIKE
		[142], // EF_HEAVENSDRIVE
		[220], // EF_POTION_BERSERK
		[303], // EF_CHEMICAL2
		[365], // EF_PRESSURE
		[380], // EF_MAGICCRASHER
		[387], // EF_FALCONASSAULT
		[512], // EF_CHEMICAL2DASH
		[537], // EF_ACIDDEMON
		[563], // EF_SCREEN_QUAKE
		[619], // EF_HYOUSENSOU
		[666], // EF_NPC_EARTHQUAKE
		[668], // EF_DRAGONFEAR
		[756], // EF_POTION_BERSERK2
		[804], // EF_TETRA
		[906] // EF_PRESSURE2
	])('%i shakes when the converted CRagEffect does', id => {
		const converted = convertedShakes(id);
		expect(converted.length).toBeGreaterThan(0);
		const { shakes } = rowShakes(id);
		expect(shakes.map(([at, duration]) => [Math.round(at), duration])).toEqual(
			converted.map(([at, duration]) => [Math.round(at), duration])
		);
	});

	it('shakes 20 times, every 5 frames, for EF_SCREEN_QUAKE (563)', () => {
		expect(rowShakes(563).shakes).toEqual(frames([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95]));
	});

	// ids that play the EZ2 .str they load, which tests do not have (RagEffect.cpp)
	it.each([
		[90, frames([50, 100, 150, 200, 250])], // EF_LORD
		[92, frames([40])], // EF_METEORSTORM: MeteorStorm
		[102, frames([35])], // EF_CRASHEARTH: FirePillarBomb
		[795, frames([35])], // EF_CRASHAXE: FirePillarBomb
		[183, frames([3, 7, 9], 200)] // EF_SUI_EXPLOSION: CAMERA_SHAKE_SHORT
	])('%i shakes at the frames of RagEffect.cpp', (id, expected) => {
		expect(rowShakes(id).shakes).toEqual(expected);
	});

	it.each([[97], [519], [732], [2373]])('%i does not shake, as in the client', id => {
		expect(rowShakes(id).shakes).toEqual([]);
	});

	it("shakes for Gravitation Field's unit at EF_GRAVITATION's first frame, 650 ms", () => {
		expect(rowShakes("'522_ground'").shakes).toEqual([[0, 650]]);
	});

	it("shakes once or twice for each of EF_PRESSURE3's (930) three spears, by PrimBubbleSwirl's fall", () => {
		// rand() % 56 = 0 and ClampedRandom(360) = 0: y -115 + 3 a frame, the angle 15 less a frame; y is -60 or
		// lower from process 19, the angle 270 at process 30 (frame 29), so it shakes then and again at process 33
		vi.spyOn(Math, 'random').mockReturnValue(0);
		expect(rowShakes(930).shakes).toEqual([...frames([29, 32]), ...frames([29, 32]), ...frames([29, 32])]);
	});
});

describe("Earth Strain's unit", () => {
	it('plays the shake row with its spikes', () => {
		expect(SkillUnit[SU.UNT_EARTHSTRAIN]).toEqual([732, 'earthstrain_quake']);
		const { added } = rowShakes('earthstrain_quake');
		expect(added.length).toBe(1);
		expect(added[0].start).toBe(1000);
	});

	it('shakes the screen every frame it stands (CSkill::OnProcess)', () => {
		const quake = new SkillUnitQuake(1000);
		quake.render(null, 999);
		expect(Camera.quakes).toEqual([]);
		quake.render(null, 1000);
		quake.render(null, 1016);
		expect(Camera.quakes.map(shake => [shake.start, shake.duration])).toEqual([
			[1000, 650],
			[1016, 650]
		]);
	});
});
