import { beforeEach, describe, expect, it, vi } from 'vitest';

// The per-class CSkillAction handlers converted by cpp2js (gen/SkillActionHandlers.gen.js), run through
// SkillActions.js: each skill's class with its bases, as CSkillActionMgr dispatches them

const spawned = [];

vi.mock('Renderer/Effects/RagEffect/gen/EZ2STREffectEx.gen.js', async importOriginal => ({
	...(await importOriginal()),
	ScreenAngle: () => 30
}));

vi.mock('Renderer/Effects/RagEffect/CppRuntime.js', async importOriginal => {
	const rt = await importOriginal();
	const names = new Map();
	const ez2strEffectMgr = {
		EffectId(name) {
			if (!names.has(name)) {
				names.set(name, 10000 + names.size);
			}
			return names.get(name);
		},
		NameOf: id => [...names].find(([, value]) => value === id)?.[0],
		FindById: () => null,
		EffectIds: () => []
	};
	// the converted code reads it on rt.g_state (a global it creates when null)
	rt.g_state.g_ez2strEffectMgr = ez2strEffectMgr;
	return {
		...rt,
		g_modeMgr: {
			GetGameMode: () => ({
				camera: { frame: { view: { values: [] } } },
				CameraDesiredYaw: () => 0,
				scene: { player: { render: { position: { x: 0, y: 0, z: 0 } } } },
				LaunchDummyEffect: () => 1
			})
		},
		g_ez2strEffectMgr: ez2strEffectMgr,
		g_effectMgr: {
			Spawn(owner, id, position) {
				// any CEffect setter the handlers call (SetAngle, SetDelay, SetTarget…)
				const effect = new Proxy(
					{ owner, id, position, positionVector: { x: 0, y: 0, z: 0 }, calls: [] },
					{
						get(target, key) {
							if (key in target || typeof key !== 'string' || !/^[A-Z]/.test(key)) {
								return target[key];
							}
							return (...args) => target.calls.push([key, ...args]);
						}
					}
				);
				spawned.push(effect);
				return effect;
			},
			Retire: () => {},
			Find: () => null
		},
		g_soundMgr: { PlayWave: () => {} },
		g_serviceOptions: { Get: () => 0 }
	};
});

const SkillActions = await import('Renderer/Effects/RagEffect/SkillActions.js');
const rt = await import('Renderer/Effects/RagEffect/CppRuntime.js');
const { SKILL_ACTION_REGISTRY } = await import('Renderer/Effects/RagEffect/gen/SkillActionHandlers.gen.js');
const rtData = await import('Renderer/Effects/RagEffect/RagEffectData.js');

function entity(gid, x, y, shapeShift = 0) {
	return { GID: gid, position: [x, y, 0], direction: 0, action: 0, objecttype: 0, attack_speed: 432, shapeShift };
}

const named = () => spawned.map(effect => rt.g_ez2strEffectMgr.NameOf(effect.id) ?? effect.id);

beforeEach(() => {
	spawned.length = 0;
});

describe('converted CSkillAction classes', () => {
	it('registers the 4th and expanded jobs and dispatches to them', () => {
		const handled = SkillActions.HANDLED;
		expect(Object.keys(SKILL_ACTION_REGISTRY).length).toBeGreaterThan(150);
		expect(handled.effect.length).toBeGreaterThan(140);
		expect(handled.damage.length).toBeGreaterThan(80);
		expect(handled.ground.length).toBeGreaterThan(15);
		expect(handled.groundCast).toEqual([5457, 6594]); // HN_JACK_FROST_NOVA, AT_GLACIER_SHARD
	});

	it('runs every handler of every class without reaching a missing member', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const ids = Object.keys(SKILL_ACTION_REGISTRY).map(Number);
		for (const form of [0, 1, 2]) {
			for (const skillId of ids) {
				const source = entity(1, 10, 10, form);
				const target = entity(2, 13, 12, form);
				SkillActions.onSkillEffect(skillId, 5, source, target);
				SkillActions.onSkillHit(skillId, source, target);
				SkillActions.onSkillDamage(skillId, source, target, 0);
				SkillActions.onGroundSkillEffect(skillId, 12, 12, 0, 5, source);
				SkillActions.onGroundSkillCast(skillId, 1000, source, [12, 12, 0]);
				SkillActions.onTargetSkillCast(skillId, 1000, source, target);
			}
		}
		const failures = warn.mock.calls.filter(call => String(call[0]).startsWith('[SkillActions]'));
		warn.mockRestore();
		expect(failures.map(call => call[0] + ' ' + call[1])).toEqual([]);
		expect(spawned.length).toBeGreaterThan(300);
	});

	it("draws Overslash as CSkillAction_IG_OVERSLASH: the slash and its bottom on use, the hit on each damage", () => {
		const source = entity(1, 10, 10);
		const target = entity(2, 13, 12);
		expect(SkillActions.onSkillEffect(5266, 5, source, target)).toBe(true);
		expect(named()).toEqual(['new_overslash', 'new_overslash_bottom']);
		expect(spawned.map(effect => effect.owner)).toEqual([2, 2]);
		spawned.length = 0;
		SkillActions.onSkillDamage(5266, source, target, 0);
		expect(named()).toEqual(['new_overslash_hit']);
		// roBrowser's own rows for them are left out
		expect(['effectId', 'effectIdOnCaster', 'hitEffectId'].map(field => SkillActions.replacesField(5266, field))).toEqual([
			true,
			true,
			true
		]);
	});

	it("turns Radiant Spear by the target's side of the screen (std::format of the name)", () => {
		SkillActions.onSkillEffect(6503, 5, entity(1, 10, 10), entity(2, 13, 12));
		// ScreenAngle 30: not between 90 and 270, the left side
		expect(named()).toEqual(['radiant_spear_leftdown_bottom', 'radiant_spear_leftdown']);
	});

	it('keeps the skills ported by hand on their own handlers and entries', () => {
		// CSkillAction_NW_ONLY_ONE_BULLET::OnSkillDamage is SkillActions' own (5406)
		SkillActions.onSkillDamage(5406, entity(1, 10, 10), entity(2, 13, 12), 0);
		expect(named()).toEqual(['only_one_bullet_hit']);
		expect(spawned[0].calls).toEqual([['SetAngle', 30]]);
		// and its OnTargetSkillCast is the converted one
		spawned.length = 0;
		SkillActions.onTargetSkillCast(5406, 1000, entity(1, 10, 10), entity(2, 13, 12));
		expect(named()).toEqual(['only_one_bullet']);
	});

	it("draws Dragonic Aura as ReceiveSkillUse's case: the aura and its bottom on the caster, the hit 100 ms later on the target", () => {
		const { EF } = rtData;
		expect(SkillActions.onSkillEffect(5210, 5, entity(1, 10, 10), entity(2, 13, 12))).toBe(true);
		expect(spawned.map(effect => [effect.owner, effect.id])).toEqual([
			[1, EF.EF_DRAGONIC_AURA],
			[1, EF.EF_DRAGONIC_AURA_BOTTOM],
			[2, EF.EF_DRAGONIC_AURA_HIT],
			[2, EF.EF_DRAGONIC_AURA_HIT_BOTTOM]
		]);
		expect(spawned.slice(2).map(effect => effect.calls)).toEqual([[['SetDelay', 100]], [['SetDelay', 100]]]);
		// the guessed caster row (a sound) is left out
		expect(SkillActions.replacesField(5210, 'effectIdOnCaster')).toBe(true);
	});

	it("spawns a status's bson effect on the actor in the client manager (CEfstAction_VIGOR::OnEfstBegin)", () => {
		expect(SkillActions.spawnStatusEffect(entity(1, 10, 10), 'vigor_buff')).toBe(true);
		expect(named()).toEqual(['vigor_buff']);
		expect(spawned[0].owner).toBe(1);
	});

	it('MulDiv rounds a * b / c as Win32', () => {
		expect([rt.MulDiv(1, 200, 3), rt.MulDiv(2, 200, 3), rt.MulDiv(-1, 200, 3), rt.MulDiv(5, 1, 2), rt.MulDiv(1, 1, 0)]).toEqual([
			67, 133, -67, 3, -1
		]);
	});
});
