import { beforeEach, describe, expect, it, vi } from 'vitest';

// CSkill's AM_SKILLSTANDENTRY (Skill.cpp): a skill unit's own case of the switch, else its CSkillObjectAction
// (gen/SkillObjectActionHandlers.gen.js, converted by cpp2js), run through SkillObjects.js. Side by side, Abyss
// Square's purple vortex (EF_ABYSS_SQUARE and its bottom) was missing: roBrowser's SkillUnit table had no row.

const spawned = [];
const retired = [];

vi.mock('Renderer/Effects/RagEffect/CppRuntime.js', async importOriginal => {
	const rt = await importOriginal();
	const names = new Map();
	const mocked = {
		...rt,
		g_ez2strEffectMgr: {
			EffectId(name) {
				if (!names.has(name)) {
					names.set(name, 10000 + names.size);
				}
				return names.get(name);
			},
			NameOf: id => [...names].find(([, value]) => value === id)?.[0]
		},
		g_effectMgr: {
			Spawn(owner, id, position, sourceActor, frame) {
				const effect = { owner, id, position, frame, calls: [] };
				for (const name of ['SetDelay', 'SetAngle', 'EnableTimeLimit', 'SetNames']) {
					effect[name] = (...args) => effect.calls.push([name, ...args]);
				}
				spawned.push(effect);
				return effect;
			},
			Retire: (owner, id) => retired.push([owner, id]),
			Find: (owner, id) => spawned.find(effect => effect.owner === owner && effect.id === id) || null,
			Has: () => false,
			HasAllocator: () => false
		}
	};
	// the converted code reads it on rt.g_state (a global it creates when null)
	rt.g_state.g_ez2strEffectMgr = mocked.g_ez2strEffectMgr;
	return mocked;
});

const { drawsSkillObject, onSkillStandEntry, onSkillObjectRemove, processesSkillObject, SkillObjectProcess } = await import(
	'Renderer/Effects/RagEffect/SkillObjects.js'
);
const { EF } = await import('Renderer/Effects/RagEffect/RagEffectData.js');
// registers EffectLifetime (CSkill::OnProcess's loops)
await import('Renderer/Effects/RagEffect/RagEffect.js');
const rt = await import('Renderer/Effects/RagEffect/CppRuntime.js');

const UNIT = 110040000;
const unit = () => ({ render: { accountId: UNIT, position: { x: 1230, y: -320, z: 1730 } } });
const ids = () => spawned.map(effect => effect.id);
const named = () => spawned.map(effect => rt.g_ez2strEffectMgr.NameOf(effect.id));

beforeEach(() => {
	spawned.length = 0;
	retired.length = 0;
});

describe('AM_SKILLSTANDENTRY', () => {
	it('draws Abyss Square with its bottom on the unit', () => {
		expect(onSkillStandEntry(277, 5, unit(), null)).toBe(true);
		expect(ids()).toEqual([EF.EF_ABYSS_SQUARE_BOTTOM, EF.EF_ABYSS_SQUARE]);
		expect(spawned.every(effect => effect.owner === UNIT)).toBe(true);
	});

	it('takes the bind trap by level', () => {
		onSkillStandEntry(260, 1, unit(), null);
		onSkillStandEntry(260, 3, unit(), null);
		onSkillStandEntry(260, 5, unit(), null);
		expect(ids()).toEqual([EF.EF_BIND_TRAP1, EF.EF_BIND_TRAP2, EF.EF_BIND_TRAP3]);
	});

	it('starts an acidified zone with its loops 10 frames later', () => {
		onSkillStandEntry(281, 1, unit(), null);
		expect(ids()).toEqual([
			EF.EF_ACIDIFIED_ZONE_FIRE_START,
			EF.EF_ACIDIFIED_ZONE_FIRE_START_BOTTOM,
			EF.EF_ACIDIFIED_ZONE_FIRE_LOOP,
			EF.EF_ACIDIFIED_ZONE_FIRE_LOOP_BOTTOM
		]);
		expect(spawned.slice(2).every(effect => effect.calls[0][0] === 'SetDelay' && effect.calls[0][1] === 10)).toBe(
			true
		);
	});

	it('turns Stratum Tremor to the camera', () => {
		onSkillStandEntry(269, 5, unit(), null);
		expect(ids()[0]).toBe(EF.EF_STRATUM_TREMOR);
		expect(ids().at(-1)).toBe(EF.EF_STRATUM_TREMOR_BOTTOM);
		expect(spawned.every(effect => effect.followCamera === 1 && effect.frame === 5)).toBe(true);
	});

	it('runs a unit without a case through its CSkillObjectAction', () => {
		expect(onSkillStandEntry(296, 1, unit(), null)).toBe(true);
		expect(named()).toEqual([
			'ground_gravitation_bottom_start',
			'ground_gravitation_start',
			'ground_gravitation_bottom_loop',
			'ground_gravitation_loop'
		]);
	});

	it('leaves the other units to roBrowser', () => {
		expect(drawsSkillObject(277)).toBe(true);
		expect(drawsSkillObject(296)).toBe(true);
		// Fire Wall: the client's case only plays a sound
		expect(drawsSkillObject(0x7f)).toBe(false);
		expect(onSkillStandEntry(0x7f, 1, unit(), null)).toBe(false);
		expect(spawned).toEqual([]);
	});
});

describe('AM_DISAPPEAR', () => {
	it('plays the end the unit class has', () => {
		const object = unit();
		onSkillStandEntry(292, 1, object, null);
		spawned.length = 0;
		onSkillObjectRemove(292, object);
		expect(named()).toEqual(expect.arrayContaining(['totem_of_tutelary_bottom_end', 'totem_of_tutelary_end']));
		expect(spawned.every(effect => effect.owner === 0)).toBe(true);
	});
});

describe('CSkill::OnProcess', () => {
	const FRAME = 1000 / 60;
	const run = (unitId, frames, entity = {}) => {
		const launched = [];
		const object = { ...unit(), LaunchEffect: id => launched.push(id) };
		const process = new SkillObjectProcess(unitId, entity, () => object, 0);
		process.render(null, (frames - 1) * FRAME);
		return launched;
	};

	// side by side, Fire Rain's flame columns and Severe Rainstorm's arrows were missing: nothing ran the unit's loop
	it("plays Fire Rain's column on the unit's first frame, then every EffectLifetime - 1 frames", () => {
		expect(processesSkillObject(261)).toBe(true);
		run(261, 17);
		expect(ids()).toEqual([EF.EF_FIRE_RAIN, EF.EF_FIRE_RAIN, EF.EF_FIRE_RAIN]);
		expect(spawned.every(effect => effect.owner === 0)).toBe(true);
	});

	it("rains Severe Rainstorm's arrows once (EF_RAIN_PARTICLE's lifetime outlasts the unit)", () => {
		run(219, 300);
		expect(ids()).toEqual([EF.EF_NEW_SEVERERAINSTORM]);
	});

	it('launches Magma Eruption on the unit', () => {
		expect(run(257, 300)).toEqual([EF.EF_NC_MAGMA_ERUPTION]);
	});

	// side by side, Makibishi, Venom Fog and the homunculus S fields drew nothing: their SkillUnit rows were Todo
	it("scatters Venom Fog over the unit's cells every EffectLifetime - 20 frames (LaunchGroundEffects)", () => {
		const mode = rt.g_modeMgr.GetGameMode();
		const dummies = [];
		const launch = vi.spyOn(mode, 'LaunchDummyEffect').mockImplementation((position, id, life) => {
			dummies.push({ x: position.x, z: position.z, id, life });
			return 1;
		});
		try {
			expect(processesSkillObject(253)).toBe(true);
			const life = rt.EffectLifetime(EF.EF_VENOMFOG);
			run(253, life - 20 + 1, { GID: UNIT, range: 1 });
			// the first frame (the timer starts at 36000), then once lifetime - 20 frames have passed: 9 cells each
			expect(dummies.length).toBe(18);
			expect(dummies.every(dummy => dummy.id === EF.EF_VENOMFOG && dummy.life === life)).toBe(true);
			// 6 client units a cell, jittered by -1..+1
			const xs = dummies.slice(0, 9).map(dummy => Math.round((dummy.x - 1230) / 6));
			expect([...new Set(xs)].sort()).toEqual([-1, 0, 1]);
		} finally {
			launch.mockRestore();
		}
	});

	it('leaves the other units to their rows', () => {
		expect(processesSkillObject(0x7f)).toBe(false);
	});
});
