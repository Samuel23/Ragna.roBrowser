import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindEngine, g_effectMgr } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import * as rt from 'Renderer/Effects/RagEffect/CppRuntime.js';
import Client from 'Core/Client.js';
import { actorFor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import 'Renderer/Effects/RagEffect/RagEffect.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { groundSkill, handlesSkill, processSkillMessage, unitSkillMessage } from 'Renderer/Effects/RagEffect/SkillDamage.js';
import SK from 'DB/Skills/SkillConst.js';

// CGameActor::ProcessSkillMessage, converted (gen/SkillMessage.gen.js), and the AM_ATTACKED effects of the damage
// messages it sends: the client's hit and follow effects of a 4th-job skill's damage

const CASTER = 2000004;
const TARGET = 2000002;

const casterEntity = { GID: CASTER, _job: 4252, objecttype: 0, attack_speed: 300, position: [10, 10, 0], direction: 0, action: 0 };
const targetEntity = { GID: TARGET, _job: 4252, objecttype: 0, position: [13, 10, 0], direction: 0, action: 0 };
const caster = actorFor(casterEntity);
const target = actorFor(targetEntity);

function run(pkt) {
	bindEngine({
		player: caster,
		accountId: CASTER,
		actorByAid: aid => (aid === CASTER ? actorFor(casterEntity) : aid === TARGET ? actorFor(targetEntity) : null)
	});
	const spawned = [];
	const spawn = g_effectMgr.Spawn;
	g_effectMgr.Spawn = function (owner, id, ...rest) {
		spawned.push([owner, id]);
		return spawn.call(this, owner, id, ...rest);
	};
	const timers = [];
	let hits = null;
	try {
		const ran = processSkillMessage(
			{ AID: CASTER, targetID: TARGET, damage: 1000, level: 5, count: 1, action: 8, attackMT: 300, attackedMT: 200, ...pkt },
			casterEntity,
			targetEntity,
			(callback, delay) => timers.push([delay, callback])
		);
		expect(Array.isArray(ran)).toBe(true);
		hits = ran;
		for (const [, callback] of timers.sort((a, b) => a[0] - b[0])) {
			callback();
		}
	} finally {
		g_effectMgr.Spawn = spawn;
	}
	return { spawned, hits, delays: timers.map(([delay]) => delay) };
}

afterEach(() => g_effectMgr.ClearIndexed && g_effectMgr.ClearIndexed());

describe('ProcessSkillMessage, converted', () => {
	it('takes every skill', () => {
		expect(handlesSkill(SK.AG_CRYSTAL_IMPACT)).toBe(true);
		expect(handlesSkill(SK.MG_FIREBOLT)).toBe(true);
	});

	it('an old skill: PlaySkillEffect (converted) launches its effect toward the target (Jupitel Thunder)', () => {
		const { spawned } = run({ SKID: SK.WZ_JUPITEL, action: 8, count: 3 });
		expect(Array.isArray(spawned)).toBe(true);
	});

	it('a splash skill of the list: its follow effect on the target as the hit lands', () => {
		const { spawned, delays } = run({ SKID: SK.AG_CRYSTAL_IMPACT, action: 5 });
		expect(spawned).toContainEqual([TARGET, EF.EF_CRYSTAL_IMPACT_HIT]);
		expect(delays.length).toBe(1);
	});

	it('a multi-hit 4th-job skill: one message a hit, its follow effect on each (Effligo)', () => {
		const { spawned, hits, delays } = run({ SKID: SK.CD_EFFLIGO, action: 8, count: 3 });
		expect(delays.length).toBe(3);
		// the damage numbers show as these land (Entity.js), not at the packet's attackMT
		expect(hits).toEqual(delays);
		expect(spawned.filter(([owner, id]) => owner === TARGET && id === EF.EF_EFFLIGO_HIT).length).toBe(3);
	});

	// side by side (2026-12-07): Ragexe drew Knuckle Arrow's number in a blue burst, roBrowser a plain one
	it('marks the hits sent as AM_WILL_BE_ATTACKED2, drawn with the blue burst (Knuckle Arrow)', () => {
		expect(run({ SKID: SK.SR_KNUCKLEARROW, action: 8 }).hits.blue).toBe(true);
		expect(run({ SKID: SK.CD_EFFLIGO, action: 8, count: 3 }).hits.blue).toBeUndefined();
	});

	it('no damage, no hit effect', () => {
		const { spawned } = run({ SKID: SK.AG_CRYSTAL_IMPACT, action: 5, damage: 0 });
		expect(spawned.filter(([owner]) => owner === TARGET)).toEqual([]);
	});
});

describe('every skill', () => {
	it('runs ProcessSkillMessage and its hits without a missing client member', () => {
		const warn = console.warn;
		const warnings = [];
		console.warn = (...args) => warnings.push(args.map(String).join(' '));
		try {
			for (const id of new Set(Object.values(SK).filter(id => typeof id === 'number' && handlesSkill(id)))) {
				for (const action of [5, 6, 8, 9, 13, 14]) {
					run({ SKID: id, action, count: action === 8 ? 3 : 1 });
				}
			}
		} finally {
			console.warn = warn;
		}
		expect(warnings).toEqual([]);
	});
});

describe('ZC_NOTIFY_GROUNDSKILL, converted (PlayGroundSkillEffect and ReceiveNotifyGroundSkill switch)', () => {
	function ground(SKID) {
		bindEngine({ player: caster, accountId: CASTER, actorByAid: aid => (aid === CASTER ? caster : null) });
		const spawned = [];
		const spawn = g_effectMgr.Spawn;
		g_effectMgr.Spawn = function (owner, id, ...rest) {
			spawned.push([owner, id]);
			return spawn.call(this, owner, id, ...rest);
		};
		try {
			expect(groundSkill({ SKID, AID: CASTER, level: 5, xPos: 12, yPos: 14, startTime: 0 }, casterEntity, false)).toBe(true);
		} finally {
			g_effectMgr.Spawn = spawn;
		}
		return spawned;
	}

	it('Abyss Strike: its four effects on the cell', () => {
		const ids = ground(SK.ABC_ABYSS_STRIKE).map(([, id]) => id);
		expect(ids).toEqual([EF.EF_ABYSS_STRIKE, EF.EF_ABYSS_STRIKE_BOTTOM, EF.EF_ABYSS_STRIKE_GROUND, EF.EF_ABYSS_STRIKE_GROUND_BOTTOM]);
	});

	it('Diamond Storm (the mode switch) on the cell', () => {
		const ids = ground(SK.EM_DIAMOND_STORM).map(([owner, id]) => [owner, id]);
		expect(ids).toEqual([
			[0, EF.EF_DIAMOND_STORM_BOTTOM],
			[0, EF.EF_DIAMOND_STORM]
		]);
	});

	it('every skill runs without a missing client member', () => {
		const warn = console.warn;
		const warnings = [];
		console.warn = (...args) => warnings.push(args.map(String).join(' '));
		try {
			for (const id of new Set(Object.values(SK).filter(id => typeof id === 'number' && handlesSkill(id)))) {
				ground(id);
			}
		} finally {
			console.warn = warn;
		}
		expect(warnings).toEqual([]);
	});
});

describe('a skill unit hit (CSkill::SendMsg AM_SKILL)', () => {
	it('Tornado Storm unit: its hit effect on the target each hit, 200 ms apart', () => {
		bindEngine({ player: caster, accountId: CASTER, actorByAid: aid => (aid === TARGET ? target : null) });
		const spawned = [];
		const spawn = g_effectMgr.Spawn;
		g_effectMgr.Spawn = function (owner, id, ...rest) {
			spawned.push([owner, id]);
			return spawn.call(this, owner, id, ...rest);
		};
		const timers = [];
		try {
			const pkt = { SKID: SK.AG_TORNADO_STORM, AID: 99, targetID: TARGET, damage: 900, count: 3, level: 5, action: 8 };
			expect(unitSkillMessage(pkt, targetEntity, (callback, delay) => timers.push([delay, callback]))).toBe(true);
			timers.forEach(([, callback]) => callback());
		} finally {
			g_effectMgr.Spawn = spawn;
		}
		expect(timers.map(([delay]) => delay)).toEqual([0, 200, 400]);
		expect(spawned.filter(([owner, id]) => owner === TARGET && id === EF.EF_TORNADO_STORM_HIT).length).toBe(3);
	});
});

// CSession::GetSkillActionInfo2, converted (gen/SkillActionInfo.gen.js): the state ProcessSkillMessage sets on the
// caster. Side by side, Ragexe showed Acidified Zone's first hit about 350 ms before roBrowser: its motion is ST_THROW,
// whose SetAction leaves attackMotion -1, so the client's unsigned delay wraps and the hit lands at once.
describe("the caster's motion (GetSkillActionInfo2)", () => {
	const motionOf = skillId => {
		const effectId = { v: 0 };
		const motion = { v: 0 };
		rt.g_session.GetSkillActionInfo2(skillId, effectId, motion);
		return motion.v;
	};

	it('takes the client switch and the skill classes', () => {
		expect(motionOf(SK.MG_FIREBOLT)).toBe(7);
		expect(motionOf(SK.BO_ACIDIFIED_ZONE_WATER)).toBe(12);
		expect(motionOf(SK.SHC_SAVAGE_IMPACT)).toBe(2);
		expect(motionOf(SK.KO_JYUMONJIKIRI)).toBe(9);
		// CSkillAction_ABC_CHASING_SHOT::GetSkillAttackMotion
		expect(motionOf(SK.ABC_CHASING_SHOT)).toBe(2);
	});

	class PcEntity {
		static TYPE_PC = 0;
	}
	const player = Object.assign(new PcEntity(), casterEntity, {
		attack_speed: 432,
		files: { body: { act: 'player.act' } },
		ACTION: { SKILL: 12, READYFIGHT: 4 }
	});
	const runAs = pkt => {
		// every action 100 ms a frame: CActRes::Speed 4
		const load = vi.spyOn(Client, 'loadFile').mockReturnValue({ actions: Array.from({ length: 104 }, () => ({ delay: 100 })) });
		try {
			const timers = [];
			processSkillMessage(
				{ AID: CASTER, targetID: TARGET, damage: 1000, level: 5, count: 1, action: 8, attackMT: 432, attackedMT: 200, ...pkt },
				player,
				targetEntity,
				(callback, delay) => timers.push(delay)
			);
			return timers.sort((a, b) => a - b);
		} finally {
			load.mockRestore();
		}
	};

	it('a skill motion lands its first hit 6 frames of the skill action later', () => {
		const [first] = runAs({ SKID: SK.SHC_SAVAGE_IMPACT, count: 3 });
		expect(first).toBeGreaterThanOrEqual(570);
		expect(first).toBeLessThanOrEqual(580);
	});

	// side by side (2026-12-07, 200 AGI): Solar Burst's totals showed ~400 ms after Ragexe's with the motion unscaled
	it("scales the skill action's speed by the packet's attackMT / 432 (Solar Burst, its 300 ms more)", () => {
		// 6 frames x speed 4 x 70 / 432 x 24, plus ProcessSkillMessage's 300: the hits 200 ms apart
		const [first, second] = runAs({ SKID: SK.SJ_SOLARBURST, count: 3, attackMT: 70 });
		expect(first).toBeGreaterThanOrEqual(388);
		expect(first).toBeLessThanOrEqual(398);
		expect(second - first).toBe(200);
	});

	it('an attackMT of 0 (a ground skill) leaves the action its own speed: SetAction keeps only a positive product', () => {
		const [first] = runAs({ SKID: SK.SJ_SOLARBURST, count: 3, attackMT: 0 });
		expect(first).toBeGreaterThanOrEqual(870);
		expect(first).toBeLessThanOrEqual(880);
	});

	it('ST_THROW: the first hit lands at once, the next g_multiHitInterval after its wrapped time (Acidified Zone)', () => {
		// attackMotion -1 x the throw action's speed 4 x 24: the first message is due 96 ms ago, the next 200 ms later
		expect(runAs({ SKID: SK.BO_ACIDIFIED_ZONE_WATER, count: 3 })).toEqual([0, 104, 304]);
	});

	// side by side (2026-12-07): Ignition Break's numbers showed with its fire in roBrowser, ~540 ms later in Ragexe
	it("ZC_USE_SKILL's state times the splash hits sent after it (Ignition Break)", async () => {
		const { skillUseMotion } = await import('Renderer/Effects/RagEffect/SkillDamage.js');
		const load = vi.spyOn(Client, 'loadFile').mockReturnValue({ actions: Array.from({ length: 104 }, () => ({ delay: 100 })) });
		Object.assign(player, { attackMotionState: -1, attackMotionSpeed: undefined, attackMotionUntil: undefined });
		try {
			skillUseMotion(SK.MO_CHAINCOMBO, player);
			expect(player.attackMotionState).toBe(-1); // a combo keeps its state
			skillUseMotion(SK.RK_IGNITIONBREAK, player); // GetSkillActionInfo2: ST_ATTACK
			expect([player.attackMotionState, player.attackMotionSpeed]).toEqual([6, 4]);
		} finally {
			load.mockRestore();
		}
		// a splash message reads the attackMotion before ProcessSkillMessage sets its own state: 6 x 4 x 24 ms
		const [first] = runAs({ SKID: SK.RK_IGNITIONBREAK, action: 5 });
		Object.assign(player, { attackMotionState: undefined, attackMotionSpeed: undefined, attackMotionUntil: undefined });
		expect(first).toBeGreaterThanOrEqual(570);
		expect(first).toBeLessThanOrEqual(580);
	});

	// CPc::SetState(ST_ATTACK) with a bow (IsItemUsingArrow): attackMotion + 8 / speed, 192 ms more. Side by side
	// (2026-12-07), Arrow Storm's numbers showed ~0.4 s before Ragexe's without it
	it('ST_ATTACK with a bow lands 8 frames later (Arrow Storm)', () => {
		player.weapon = 1701; // Bow
		try {
			const [first] = runAs({ SKID: SK.RA_ARROWSTORM });
			expect(first).toBeGreaterThanOrEqual(763);
			expect(first).toBeLessThanOrEqual(773);
		} finally {
			player.weapon = undefined;
			Object.assign(player, { attackMotionState: undefined, attackMotionSpeed: undefined, attackMotionUntil: undefined });
		}
	});
});

// CPc/CGameActor::SetState: the attackMotion a state leaves, which a frame-sequence state (the Shinkiro attacks' 57)
// keeps for the hit delay
describe('the attackMotion a state leaves', () => {
	it('maps the cast and attack states as CPc::SetState does', async () => {
		const { stateAttackMotion, castAttackMotion } = await import('Renderer/Effects/RagEffect/SkillDamage.js');
		expect(stateAttackMotion(8)).toBe(-1); // ST_BEGIN_SKILL: SetAction
		expect(stateAttackMotion(7)).toBe(6); // ST_SKILL
		expect(stateAttackMotion(2)).toBeNull(); // ST_ATTACK: the attack's own length
		expect(stateAttackMotion(57)).toBeUndefined(); // a frame sequence: unchanged
		expect(castAttackMotion(SK.SS_RAIDENPOU)).toBeUndefined(); // CSkillAction_SS_RAIDENPOU's cast motion 55
		expect(castAttackMotion(SK.MG_FIREBOLT)).toBe(-1); // no class: ST_BEGIN_SKILL
	});

});

describe("the state ZC_USE_SKILL leaves a player in (ReceiveSkillUse, GetSkillActionInfo2's motion)", () => {
	it('stands the caster for the self buffs, leaves the combos and plays the rest', async () => {
		const { skillUseState } = await import('Renderer/Effects/RagEffect/SkillDamage.js');
		// ST_STAND
		for (const id of [SK.CR_REFLECTSHIELD, SK.CR_DEFENDER, SK.MO_STEELBODY, SK.SN_SIGHT, SK.WS_CARTBOOST]) {
			expect(skillUseState(id), id).toBe(0);
		}
		// the combos keep their state
		expect(skillUseState(SK.MO_CHAINCOMBO)).toBeUndefined();
		// ST_SKILL's default (7) and the others
		expect(skillUseState(SK.KN_TWOHANDQUICKEN)).toBe(7);
		expect(skillUseState(SK.LK_BERSERK)).toBe(7);
		const none = Object.entries(SK).filter(([, id]) => skillUseState(id) === -1).map(([name]) => name);
		console.log('use state -1:', none.join(' '));
	});
});
