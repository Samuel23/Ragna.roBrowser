import { beforeEach, describe, expect, it, vi } from 'vitest';

// CSkillActionMgr's handlers that turn a skill's effect toward its target on screen
// (SkillActions.js, from Contents/Skills/SkillAction*.cpp and SkillInfo.cpp)

const angle = { value: 0 };
const yaw = { value: 0 };
const minEffect = { value: 0 };
const spawned = [];
const sounds = [];

vi.mock('Renderer/Effects/RagEffect/gen/EZ2STREffectEx.gen.js', async importOriginal => ({
	...(await importOriginal()),
	ScreenAngle: () => angle.value
}));

vi.mock('Renderer/Effects/RagEffect/CppRuntime.js', async importOriginal => {
	const rt = await importOriginal();
	const mocked = {
		...rt,
		g_modeMgr: {
			GetGameMode: () => {
				// the runtime's game mode (LaunchDummyEffect, the scene's terrain...), with the test's camera and scene
				const mode = rt.g_modeMgr.GetGameMode();
				return {
					LaunchDummyEffect: mode.LaunchDummyEffect.bind(mode),
					SendMsg: mode.SendMsg.bind(mode),
					SpawnArrowEffectToPosition: () => {},
					WorldCell: mode.WorldCell.bind(mode),
					camera: { frame: { view: { values: [] } } },
					CameraDesiredYaw: () => yaw.value,
					scene: {
						terrain: { Height: () => 0 },
						player: { render: { position: { x: 0, y: 0, z: 0 } }, LaunchEffect: () => null },
						GetGameActorByAidIncludeMe: () => null,
						GetGameActorByAID: () => null,
						GetSkillByAID: () => null
					}
				};
			}
		},
		g_ez2strEffectMgr: {
			EffectId: name => (name === 'missing' ? -1 : 10000 + name.length),
			FindById: () => null,
			EffectIds: () => [10001]
		},
		g_effectMgr: {
			Spawn(owner, id, position) {
				const effect = { owner, id, position, calls: [] };
				for (const method of ['SetAngle', 'SetFlipX', 'SetFlipY', 'SetDelay', 'SetPitch', 'SetScale', 'SetLifeTime', 'AddEvent']) {
					effect[method] = value => effect.calls.push([method, value]);
				}
				spawned.push(effect);
				return effect;
			},
			Find: (owner, id) => spawned.find(effect => effect.owner === owner && effect.id === id) || null,
			HasAllocator: id => rt.g_effectMgr.HasAllocator(id)
		},
		g_soundMgr: { PlayWave: name => sounds.push(name) },
		g_serviceOptions: { Get: () => minEffect.value }
	};
	// the converted code reads it on rt.g_state (a global it creates when null)
	rt.g_state.g_ez2strEffectMgr = mocked.g_ez2strEffectMgr;
	return mocked;
});

const {
	getDirection,
	sonicClawWave,
	pierceStroke,
	onSkillEffect,
	onSkillHit,
	onSkillDamage,
	onGroundSkillEffect,
	onNotifySkill,
	onSkillCast,
	onTargetSkillCast,
	drawsCastEffects,
	EF_LOCKON,
	breathDirection,
	applyAnimalForm,
	replacesField,
	SHAPESHIFT_WERERAPTOR
} = await import('Renderer/Effects/RagEffect/SkillActions.js');
const { EF: EF_ID } = await import('Renderer/Effects/RagEffect/RagEffectData.js');

function entity(gid, x, y) {
	return { GID: gid, position: [x, y, 0], direction: 0, objecttype: 0, attack_speed: 432 };
}

beforeEach(() => {
	spawned.length = 0;
	sounds.length = 0;
	yaw.value = 0;
	minEffect.value = 0;
});

describe('screen direction', () => {
	it('splits the screen as CSkillAction_Direction::GetDirection', () => {
		expect([0, 60, 61, 120, 121, 240, 241, 300, 301, 360].map(getDirection)).toEqual([
			3, 3, 0, 0, 1, 1, 2, 2, 3, 3
		]);
		expect(getDirection(-1)).toBe(-1);
		expect(getDirection(361)).toBe(-1);
	});

	it("picks Sonic Claw's wave by 30 degree sector of angle + 105: the target's hour on a clock", () => {
		expect([0, 14, 15, 45, 90, 180, 254, 255, 270, 300, 359].map(sonicClawWave)).toEqual([
			3, 3, 5, 5, 6, 9, 11, 12, 12, 1, 3
		]);
	});

	it("draws Dragonic Pierce's stroke flipped and turned by direction", () => {
		expect(pierceStroke(30)).toEqual({ horizontal: true, flip: true, rotation: 30 });
		expect(pierceStroke(180)).toEqual({ horizontal: true, flip: false, rotation: 0 });
		expect(pierceStroke(90)).toEqual({ horizontal: false, flip: true, rotation: 0 });
		expect(pierceStroke(270)).toEqual({ horizontal: false, flip: false, rotation: 0 });
		expect(pierceStroke(-5)).toBe(null);
	});
});

describe('handlers', () => {
	it("runs ReceiveSkillUse without a source actor: the heal on the target (Mediale Votum's ticks, srcAID 0)", async () => {
		const { actorFor } = await import('Renderer/Effects/RagEffect/RagEffectRenderer.js');
		const target = entity(2, 10, 10);
		const launched = [];
		actorFor(target).LaunchEffect = id => launched.push(id);
		// AL_HEAL with 2500 healed: EF_HEAL2 on the target
		expect(onSkillEffect(28, 2500, null, target, 2)).toBe(true);
		expect(launched).toEqual([EF_ID.EF_HEAL2]);
		// a CSkillAction handler still needs its source
		expect(onSkillEffect(5435, 5, null, target)).toBe(false);
	});

	it("spawns Sonic Claw and the wave of the target's sector on the caster", () => {
		angle.value = 90;
		expect(onSkillEffect(5435, 5, entity(1, 10, 10), entity(2, 10, 5))).toBe(true);
		expect(spawned.map(e => [e.owner, e.id])).toEqual([
			[1, 10000 + 'chul_ho_sonic_claw'.length],
			[1, 10000 + 'chul_ho_sonic_claw_wave_9'.length]
		]);
	});

	it('lays Radiant Spear on the ground under the target', () => {
		angle.value = 200;
		onSkillEffect(6503, 1, entity(1, 10, 10), entity(2, 4, 10));
		expect(spawned.map(e => e.owner)).toEqual([0, 0]);
		expect(spawned[0].position).toMatchObject({ x: 22.5, z: 52.5 });
		expect(spawned[0].id).toBe(10000 + 'radiant_spear_rightdown_bottom'.length);
	});

	it("holds Dragonic Pierce's stroke and ground to two thirds of the attack motion", () => {
		angle.value = 180;
		onSkillEffect(6502, 5, entity(1, 10, 10), entity(2, 4, 10));
		expect(spawned.map(e => e.owner)).toEqual([2, 2]);
		expect(spawned[0].calls).toEqual([
			['SetDelay', 288],
			['SetFlipX', false],
			['SetAngle', 0]
		]);
		expect(spawned[1].calls).toEqual([['SetDelay', 288]]);
	});

	it('turns the cannons from the caster and the shots away from the target', () => {
		angle.value = 45;
		onSkillEffect(6508, 5, entity(1, 10, 10), entity(2, 15, 15));
		onSkillEffect(5355, 5, entity(1, 10, 10), entity(2, 15, 15));
		expect(spawned.map(e => [e.owner, e.calls])).toEqual([
			[0, [['SetAngle', 225]]],
			[1, [['SetAngle', 225]]]
		]);
	});

	it('turns the hit of Only One Bullet and Wild Walk at each hit, and Crescive Bolt on the packet', () => {
		angle.value = 300;
		expect(onSkillDamage(5406, entity(1, 0, 0), entity(2, 5, 5), 0)).toBe(true);
		expect(onSkillHit(5334, entity(1, 0, 0), entity(2, 5, 5))).toBe(true);
		expect(spawned.map(e => [e.owner, e.calls])).toEqual([
			[2, [['SetAngle', 300]]],
			[
				1,
				[
					['SetAngle', 480],
					['SetDelay', 288]
				]
			]
		]);
	});

	it('throws Kunai Waikyoku from the caster toward the cell', () => {
		angle.value = 10;
		expect(onGroundSkillEffect(5485, 20, 20, 0, 5, entity(1, 10, 10))).toBe(true);
		expect(spawned[0]).toMatchObject({ owner: 0, position: { x: 52.5, z: 52.5 }, calls: [['SetAngle', 10]] });
	});

	it('plays the were-raptor skills only in that form', () => {
		angle.value = 180;
		const source = entity(1, 10, 10);
		onSkillEffect(6533, 1, source, entity(2, 4, 10));
		expect(spawned).toHaveLength(0);
		applyAnimalForm(source, 1680, true);
		expect(source.shapeShift).toBe(SHAPESHIFT_WERERAPTOR);
		onSkillEffect(6533, 1, source, entity(2, 4, 10));
		onSkillHit(6533, source, entity(2, 4, 10));
		expect(spawned.map(e => [e.owner, e.calls])).toEqual([
			[1, [['SetAngle', 180]]],
			[
				2,
				[
					['SetFlipX', true],
					['SetAngle', 0]
				]
			]
		]);
		applyAnimalForm(source, 1680, false);
		expect(source.shapeShift).toBe(0);
	});

	it("picks Dragon Breath's breath by the caster's heading on screen, as CGameMode::ReceiveNotifySkill", () => {
		const ids = ['05', '01', '11', '07'];
		expect([0, 1, 89, 90, 179, 180, 269, 270, 359].map(a => breathDirection(a, ids))).toEqual([
			'07',
			'05',
			'05',
			'01',
			'01',
			'11',
			'11',
			'07',
			'07'
		]);
	});

	it('breathes fire from the caster and bursts it on the target, once per breath on the caster', () => {
		yaw.value = 45;
		const source = entity(1, 10, 10);
		const target = entity(2, 14, 14);
		expect(onNotifySkill(2008, 1, source, target)).toBe(true);
		// EF_NEW_DRAGONBREATH_05 held 200 ms, then the bomb and its bottom held 350 ms
		expect(spawned.map(e => [e.owner, e.id, e.calls])).toEqual([
			[1, 1381, [['SetDelay', 200]]],
			[2, 1378, [['SetDelay', 350]]],
			[2, 1379, [['SetDelay', 350]]]
		]);
		expect(sounds).toHaveLength(1);
		onNotifySkill(2008, 1, source, target);
		expect(spawned.filter(e => e.id === 1381)).toHaveLength(1);
	});

	it("plays the minimised Dragon Breath ids when TT_MIN_EFFECT_ON_OFF is set, and water's for RK_DRAGONBREATH_WATER", () => {
		minEffect.value = 1;
		yaw.value = 100;
		onNotifySkill(5004, 1, entity(1, 0, 0), entity(2, 1, 1));
		// EF_NEW_DRAGONBREATH_WATER_01 + 0x8b, then EF_MINEFFECT_DRAGONBREATH_WATER_BOMB
		expect(spawned.map(e => [e.owner, e.id])).toEqual([
			[1, 1388 + 0x8b],
			[2, 1526]
		]);
	});

	it('needs a target for a notified skill', () => {
		expect(onNotifySkill(2008, 1, entity(1, 0, 0), null)).toBe(false);
		expect(onNotifySkill(1, 1, entity(1, 0, 0), entity(2, 1, 1))).toBe(false);
		expect(spawned).toEqual([]);
	});

	it("puts Comet on each target only, and Cart Cannon's fire on the caster before the explosion", () => {
		const source = entity(1, 10, 10);
		const target = entity(2, 14, 14);
		onNotifySkill(2213, 5, source, target);
		// EF_NEW_COMET and its bottom
		expect(spawned.map(e => [e.owner, e.id])).toEqual([
			[2, 1413],
			[2, 1414]
		]);
		spawned.length = 0;
		onNotifySkill(2477, 5, source, target);
		expect(spawned.map(e => [e.owner, e.id, e.calls])).toEqual([
			[1, 1360, [['SetDelay', 200]]],
			[1, 1361, [['SetDelay', 200]]],
			[2, 1358, [['SetDelay', 400]]],
			[2, 1359, [['SetDelay', 400]]]
		]);
	});

	it("holds Ray of Genesis's hit by the caster's motion speed (render.speed * 100 + 100 ms)", () => {
		const source = entity(1, 10, 10);
		source._renderSpeed = 4;
		onNotifySkill(2321, 5, source, entity(2, 12, 12));
		expect(spawned.map(e => [e.owner, e.id, e.calls])).toEqual([[2, 1427, [['SetDelay', 500]]]]);
	});

	it('lays three Jack Frost ice round the target, off any actor', () => {
		onNotifySkill(2204, 1, entity(1, 10, 10), entity(2, 20, 20));
		expect(spawned).toHaveLength(3);
		for (const effect of spawned) {
			expect(effect.owner).toBe(0);
			expect([1443, 1444, 1445]).toContain(effect.id);
			// 5 to 14 units from the target's centre (102.5, 102.5)
			const distance = Math.hypot(effect.position.x - 102.5, effect.position.z - 102.5);
			expect(distance).toBeGreaterThanOrEqual(4.99);
			expect(distance).toBeLessThan(15);
		}
	});

	it("plays a skill's own cast effects on the caster for the cast time (LaunchSkillActorEffect)", () => {
		expect(onSkillCast(2213, 11000, entity(1, 10, 10))).toBe(true);
		// EF_NEW_COMET_CAST_BOTTOM, EF_NEW_COMET_CAST
		expect(spawned.map(e => [e.owner, e.id, e.calls])).toEqual([
			[1, 1415, [['SetLifeTime', 11000]]],
			[1, 1421, [['SetLifeTime', 11000]]]
		]);
		spawned.length = 0;
		minEffect.value = 1;
		onSkillCast(2213, 11000, entity(1, 10, 10));
		expect(spawned.map(e => e.id)).toEqual([1536, 1539]);
		// no cast time, no cast effect; a skill without its own cast effects is left to its rows
		spawned.length = 0;
		expect(onSkillCast(2213, 0, entity(1, 10, 10))).toBe(false);
		expect(onSkillCast(1, 1000, entity(1, 10, 10))).toBe(false);
		expect(spawned).toEqual([]);
	});

	it("starts Climax's loop 200 ms in and ends it with the cast", () => {
		onSkillCast(5232, 3000, entity(1, 10, 10));
		expect(spawned.map(e => [e.id, e.calls])).toEqual([
			[1802, []],
			[1803, [['SetDelay', 200], ['SetLifeTime', 2800]]]
		]);
	});

	it("turns Arm Cannon's cast by the caster's heading on screen", () => {
		yaw.value = 45;
		onSkillCast(2261, 1000, entity(1, 10, 10));
		// EF_NEW_ARMSCANNON_05_UP and the id after it, then the cast and its bottom
		expect(spawned.map(e => e.id)).toEqual([EF_ID.EF_NEW_ARMSCANNON_05_UP, EF_ID.EF_NEW_ARMSCANNON_05_UP + 1, 1384, 1385]);
	});

	it("gives a cast on another actor the lock-on circle, or the skill's own magic target", () => {
		const source = entity(1, 10, 10);
		const target = entity(2, 12, 12);
		expect(onTargetSkillCast(2213, 1000, source, target)).toBe(EF_LOCKON);
		expect(onTargetSkillCast(2204, 1000, source, target)).toBe(1448);
		expect(spawned).toEqual([]);
		expect(onTargetSkillCast(2214, 1000, source, target)).toBe(0);
		expect(onTargetSkillCast(2236, 1000, source, target)).toBe(0);
		expect(spawned.map(e => [e.owner, e.id, e.calls])).toEqual([
			[2, 1637, []],
			[2, 1651, [['SetLifeTime', 1000]]]
		]);
	});

	it("launches a trap's or Death Bound's CRagEffect on the target, after its sound", async () => {
		const { bindEngine } = await import('Renderer/Effects/RagEffect/CppRuntime.js');
		const launched = [];
		bindEngine({ spawnEffect: (owner, id) => launched.push([owner.render.accountId, id]) });
		onNotifySkill(2239, 1, entity(1, 10, 10), entity(2, 12, 12));
		// RA_CLUSTERBOMB: EF_M03 and hunter_landmine.wav
		expect(launched).toEqual([[2, 585]]);
		expect(sounds).toEqual(['effect\\hunter_landmine.wav']);
		// RK_DEATHBOUND wants the caster in view; NPC_HELLJUDGEMENT a target other than it
		launched.length = 0;
		onNotifySkill(2003, 1, null, entity(2, 12, 12));
		const self = entity(3, 12, 12);
		onNotifySkill(662, 1, self, self);
		expect(launched).toEqual([]);
		onNotifySkill(2003, 1, entity(1, 10, 10), entity(2, 12, 12));
		expect(launched).toEqual([[2, 183]]);
	});

	it("puts Fallen Empire's hit on the target held 100 ms (ReceiveNotifySkill; its blow is ProcessSkillMessage's)", () => {
		onNotifySkill(2329, 1, entity(1, 10, 10), entity(2, 11, 10));
		// EF_NEW_FALLENEMPIRE_HIT (ReceiveNotifySkill); EF_NEW_FALLENEMPIRE and its bottom come from the caster's
		// ProcessSkillMessage (SkillDamage.js)
		expect(spawned.map(e => [e.owner, e.id, e.calls])).toEqual([[2, 1572, [['SetDelay', 100]]]]);
		expect(replacesField(2329, 'effectId')).toBe(true);
	});

	it("plays ReceiveNotifySkill's converted case of a 4th job skill on the target (Fatal Shadow Crow)", () => {
		expect(onNotifySkill(5294 /* SHC_FATAL_SHADOW_CROW */, 5, entity(1, 10, 10), entity(2, 11, 10))).toBe(true);
		expect(spawned.map(e => [e.owner, e.id])).toEqual([
			[2, EF_ID.EF_FATAL_SHADOW_CROW],
			[2, EF_ID.EF_FATAL_SHADOW_CROW_BOTTOM]
		]);
	});

	it("plays a 4th job skill's own CSkillAction::OnSkillCast for the cast time", async () => {
		// MT_ENERGY_CANNONADE: its named cast bottom and cast, SetLifeTime(delay)
		expect(onSkillCast(6508, 1200, entity(1, 10, 10))).toBe(true);
		expect(spawned.map(e => [e.owner, e.id, e.calls])).toEqual([
			[1, 10000 + 'energy_cannonade_cast_bottom'.length, [['SetLifeTime', 1200]]],
			[1, 10000 + 'energy_cannonade_cast'.length, [['SetLifeTime', 1200]]]
		]);
		// IG_ATTACK_STANCE: the start for its own length, the rest 100 ms short of the cast
		spawned.length = 0;
		onSkillCast(5260, 1000, entity(1, 10, 10));
		expect(spawned.map(e => e.calls)).toEqual([[], [['SetLifeTime', 900]], [['SetLifeTime', 900]]]);
		// MT_SPARK_BLASTER: EF_NEW_BATTLE_W_ENTITY launched on the caster for delay / 16 frames
		const { bindEngine } = await import('Renderer/Effects/RagEffect/CppRuntime.js');
		const launched = [];
		bindEngine({
			spawnEffect: (owner, id) => ({ SendMsg: (sender, message, a, b) => launched.push([id, message, b]) })
		});
		expect(onSkillCast(6002, 1600, entity(1, 10, 10))).toBe(true);
		expect(launched).toEqual([[1938, 80, 100]]);
		expect(drawsCastEffects(6508)).toBe(true);
	});

	it("leaves a ported skill's rows that the client draws otherwise", () => {
		expect(drawsCastEffects(2213)).toBe(true);
		expect(drawsCastEffects(1)).toBe(false);
		expect(replacesField(2213, 'effectId')).toBe(true);
		expect(replacesField(2213, 'effectIdOnCaster')).toBe(true);
		expect(replacesField(2454, 'beforeHitEffectId')).toBe(true);
		// Cart Cannon's cannon is ReceiveSkillUse's, from the caster toward the target
		expect(replacesField(2477, 'effectId')).toBe(true);
	});

	it('leaves the other skills to their rows', () => {
		expect(onSkillEffect(1, 1, entity(1, 0, 0), entity(2, 1, 1))).toBe(false);
		expect(replacesField(5435, 'effectId')).toBe(true);
		// a skill with a class has no follow effect on its hits (GameObject.cpp), the class drawing none of its own
		expect(replacesField(5435, 'hitEffectId')).toBe(true);
		// Radiant Spear's class draws the spear (its name by std::format), not the merged EZ2 rows
		expect(replacesField(6503, 'effectId')).toBe(true);
		expect(replacesField(6503, 'hitEffectId')).toBe(true);
		// by id: Dragon Breath's hit is the bomb ReceiveNotifySkill spawns
		expect(replacesField(2008, 'hitEffectId')).toBe(true);
		expect(replacesField(2008, 'effectId')).toBe(false);
	});
});

// CGameMode::ReceiveSkillUse's 4th-job cases (gen/SkillUseEffect.gen.js, converted with tools/cpp2js)
describe('ReceiveSkillUse cases', async () => {
	const { SKILL_USE_EFFECT_IDS } = await import('Renderer/Effects/RagEffect/gen/SkillUseEffect.gen.js');
	const { effectLists } = await import('Renderer/Effects/RagEffect/ClientEffect.js');
	const SK = (await import('DB/Skills/SkillConst.js')).default;

	it('run on the caster and the target, each effect one EffectLists draws', () => {
		const missing = [];
		for (const skillId of SKILL_USE_EFFECT_IDS) {
			spawned.length = 0;
			expect(onSkillEffect(skillId, 5, entity(1, 100, 100), entity(2, 103, 100), 2)).toBe(true);
			for (const effect of spawned) {
				if (!effectLists.HasAllocator(effect.id)) {
					missing.push([skillId, effect.id]);
				}
			}
		}
		expect(missing).toEqual([]);
	});

	it('Third Flame Bomb: the bomb and its bottom on the target, in place of the row', () => {
		onSkillEffect(SK.IQ_THIRD_FLAME_BOMB, 5, entity(1, 100, 100), entity(2, 103, 100), 2);
		expect(spawned.map(effect => [effect.owner, effect.id])).toEqual([
			[2, EF_ID.EF_THIRD_FLAME_BOMB],
			[2, EF_ID.EF_THIRD_FLAME_BOMB_BOTTOM]
		]);
		expect(replacesField(SK.IQ_THIRD_FLAME_BOMB, 'effectId')).toBe(true);
		expect(replacesField(SK.IQ_THIRD_FLAME_BOMB, 'hitEffectId')).toBe(false);
	});
});
