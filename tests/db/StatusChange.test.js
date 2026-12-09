import { afterEach, describe, expect, it } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { STATUS_CHANGE_IDS } from 'Renderer/Effects/RagEffect/gen/StatusChange.gen.js';
import { clientStatusChange, playsStatus, setRoBrowserStatusIds } from 'Renderer/Effects/RagEffect/StatusChange.js';
import { actorFor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { bindEngine, g_activeSkillEffects, g_session, g_state } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import 'Renderer/Effects/RagEffect/RagEffect.js';

// the scene: the one actor under test; LaunchEffect lists the effect on it as CGameActor::LaunchEffect
let current = null;
bindEngine({
	accountId: 2000002,
	actorByAid: () => current,
	// EffectLists, as RagEffectEngine binds it
	hasClientEffect: id => effectLists.HasAllocator(id),
	spawnClientEffect: (aid, id, position) => effectLists.Spawn(aid, id, position),
	findClientEffect: (aid, id) => effectLists.Find(aid, id),
	retireClientEffect(aid, id) {
		const effect = effectLists.Find(aid, id);
		if (effect) {
			effectLists.Retire(effect);
		}
	},
	retireClientEffectObject: effect => effectLists.Retire(effect),
	spawnEffect(owner, effectId) {
		if (!owner) {
			return null;
		}
		// a CRagEffect enough for what the statuses set on it (state.colorChannels…, SendMsg)
		const anything = () => new Proxy(function () {}, { get: (target, key) => (key in target ? target[key] : anything()), apply: () => 0 });
		const effect = Object.assign(anything(), { SendMsg() {} });
		owner.effectList.push({ effectId, needCleanUp: false, effect });
		return effect;
	}
});

// CGameActor::SendMsg(AM_STATUS_CHANGE) (GameObject.cpp), converted: gen/StatusChange.gen.js

afterEach(() => {
	for (const list of [...effectLists.active.values()]) {
		for (const effect of [...list]) {
			effectLists.Retire(effect);
		}
	}
});

function actor() {
	const result = createEffectActor();
	result.render.accountId = 2000002;
	result.render.isCharacter = 1;
	current = result;
	return result;
}

describe('AM_STATUS_CHANGE', () => {
	it('has the 277 statuses of the client switch', () => {
		expect(STATUS_CHANGE_IDS.length).toBe(277);
		// EFST_HANDICAPSTATE_FROSTBITE (1208), EFST_EXPLOSIONSPIRITS (86)
		expect(STATUS_CHANGE_IDS).toContain(1208);
		expect(STATUS_CHANGE_IDS).toContain(86);
	});

	it('turns every status on and off', () => {
		for (const id of STATUS_CHANGE_IDS) {
			const target = actor();
			expect(() => target.StatusChange(id, 1, 1, 0, 0, 0), `status ${id} on`).not.toThrow();
			expect(() => target.StatusChange(id, 0, 0, 0, 0, 0), `status ${id} off`).not.toThrow();
		}
	});

	it('starts and ends an effect with its status', () => {
		// EFST_NJ_BUNSINJYUTSU (207): EF_BUNSINJYUTSU while on
		const target = actor();
		target.StatusChange(207, 1, 0, 0, 0, 0);
		expect(target.HasId(617)).toBe(true);
		target.StatusChange(207, 0, 0, 0, 0, 0);
		expect(target.HasId(617)).toBe(false);
	});

	it('drops afterimages for Hallucination Walk (EFST_HALLUCINATIONWALK 334, EFST_NPC_HALLUCINATIONWALK 869)', () => {
		// CGameActor::SendMsg launches EF_MAKEHALLU (SpawnActorHallucination: a CHalluPC copy every 20 frames)
		// and ends it with the status; the client has no trail of its own for the status
		for (const status of [334, 869]) {
			const target = actor();
			target.StatusChange(status, 1, 0, 0, 0, 0);
			expect(target.HasId(EF.EF_MAKEHALLU)).toBe(true);
			target.StatusChange(status, 0, 0, 0, 0, 0);
			expect(target.HasId(EF.EF_MAKEHALLU)).toBe(false);
		}
	});

	it("drops Hallucination Walk's copies as players for every player job (CSession::IsPlayerJob)", () => {
		// a 3rd or 4th job (Guillotine Cross 4065, Shadow Cross 4254) is a player: SpawnActorHallucination makes a
		// CHalluPC. Taken for a non-player, it made a CHalluNPC, which draws nothing
		for (const job of [0, 30, 4001, 4065, 4254, 4302, 5999]) {
			expect(!!g_session.IsPlayerJob(job)).toBe(true);
		}
		for (const job of [-1, 31, 1002, 4000, 6000, 6017, 20000]) {
			expect(!!g_session.IsPlayerJob(job)).toBe(false);
		}
	});

	it('plays Hallucination Walk through the client code, not a roBrowser trail', async () => {
		// MapEngine/Entity.js used to keep EFST_HALLUCINATIONWALK for itself (a blur trail, blurType 3)
		const fs = await import('node:fs');
		const source = fs.readFileSync('src/Engine/MapEngine/Entity.js', 'utf8');
		const list = source.slice(source.indexOf('setRoBrowserStatusIds(['), source.indexOf(']);', source.indexOf('setRoBrowserStatusIds([')));
		expect(list).not.toContain('HALLUCINATIONWALK');
		expect(fs.readFileSync('src/Renderer/Entity/EntityRender.js', 'utf8')).not.toContain('HALLUCINATIONWALK');
		setRoBrowserStatusIds([]);
		expect(playsStatus(334)).toBe(true);
		expect(playsStatus(869)).toBe(true);
	});

	it('spawns and retires the CEffect family on the actor (Frostbite)', () => {
		// EFST_HANDICAPSTATE_FROSTBITE (1208): EF_STATE_FROSTBITE (2270, CEZ2STRScreenEffect) and
		// EF_FROSTBITE_SCREEN (CFullScreenEffect) while on
		const target = actor();
		target.StatusChange(1208, 1, 0, 0, 0, 0);
		expect(effectLists.Find(2000002, 2270)).not.toBeNull();
		target.StatusChange(1208, 0, 0, 0, 0, 0);
		expect(effectLists.Find(2000002, 2270)).toBeNull();
	});

	it("relaunches the player's statuses on a new map (CPlayer::ReapplySkillEffects)", () => {
		// EFST_OFFERTORIUM (716): EF_AB_OFFERTORIUM_RING (1057)
		const player = actor();
		g_activeSkillEffects.push({ id: 716, value1: 0, value2: 0, value3: 0 });
		player.ReapplySkillEffects();
		g_activeSkillEffects.length = 0;
		expect(player.HasId(1057)).toBe(true);
		expect(g_state.g_statusRefreshSuppressed).toBe(1);
	});

	it("sends the player's status on only where ApplyStatusChange reaches its last line", () => {
		const player = actor();
		// EFST_OFFERTORIUM (716) has a case of its own in both switches
		expect(player.PlayerStatusChangeSent(716, 1)).toBe(true);
		expect(player.PlayerStatusChangeSent(716, 0)).toBe(true);
		// EFST_FLOWER_LEAF (675) and EFST_MONSTER_TRANSFORM (621) return from their case
		expect(player.PlayerStatusChangeSent(675, 1)).toBe(false);
		expect(player.PlayerStatusChangeSent(621, 1)).toBe(false);
		// a status with no case: the default returns
		expect(player.PlayerStatusChangeSent(100000, 1)).toBe(false);
		// EFST_SHADOW_EXCEED (1192), a CEfstAction: ApplyStatusChange's default goes on for it when it starts and
		// returns when it ends; ReceiveStatusChangeNotice (ZC_MSG_STATE_CHANGE, its end) the other way round
		expect(player.PlayerStatusChangeSent(1192, 1, 0)).toBe(true);
		expect(player.PlayerStatusChangeSent(1192, 0, 0)).toBe(false);
		expect(player.PlayerStatusChangeSent(1192, 1, 1)).toBe(false);
		expect(player.PlayerStatusChangeSent(1192, 0, 1)).toBe(true);
	});

	it("runs a status's CEfstAction: Shadow Exceed's trail ends with it (CEfstAction_SHADOW_EXCEED)", () => {
		const target = actor();
		expect(playsStatus(1192)).toBe(true);
		// on when the actor comes into view with it (flag 1): EF_KAGEMUSYA; a status change (flag 0) leaves it
		// to the cast's effect (CShadowExceedNew::IsAlive)
		target.StatusChange(1192, 1, 1, 0, 0, 0);
		expect(target.HasId(EF.EF_KAGEMUSYA)).toBe(false);
		target.StatusChange(1192, 1, 1, 0, 1, 0);
		expect(target.HasId(EF.EF_KAGEMUSYA)).toBe(true);
		target.StatusChange(1192, 0, 0, 0, 0, 0);
		expect(target.HasId(EF.EF_KAGEMUSYA)).toBe(false);
	});

	it("launches ApplyStatusChange's own effects on the player (Siren: EF_HEARTASURA)", () => {
		const entity = { GID: 2000002, objecttype: 0, position: [10, 10, 0] };
		clientStatusChange(entity, 434, 1, [0, 0, 0], 0);
		expect(actorFor(entity).HasId(EF.EF_HEARTASURA)).toBe(true);
	});

	it('retires the very effect found (EffectLists::Retire(effect, 1)): D-Machine on another actor', () => {
		const target = actor();
		target.StatusChange(1237, 1, 1, 0, 0, 0);
		expect(effectLists.Find(2000002, EF.EF_NEW_D_MACHINE)).not.toBeNull();
		target.StatusChange(1237, 0, 0, 0, 0, 0);
		expect(effectLists.Find(2000002, EF.EF_NEW_D_MACHINE)).toBeNull();
	});

	it("ends the player's effects from ReceiveStatusChangeNotice's off switch (D-Machine's bubble)", () => {
		// EFST_D_MACHINE (1237): ApplyStatusChange spawns EF_NEW_D_MACHINE on the player; its end comes as
		// ZC_MSG_STATE_CHANGE, whose last line the status does not reach: the off switch retires the bubble and
		// plays EF_NEW_D_MACHINE_END
		const entity = { GID: 2000002, objecttype: 0, position: [10, 10, 0] };
		clientStatusChange(entity, 1237, 1, [1, 0, 0], 0);
		expect(effectLists.Find(2000002, EF.EF_NEW_D_MACHINE)).not.toBeNull();
		clientStatusChange(entity, 1237, 0, [], 0, true);
		expect(effectLists.Find(2000002, EF.EF_NEW_D_MACHINE)).toBeNull();
		expect(effectLists.Find(2000002, EF.EF_NEW_D_MACHINE_END)).not.toBeNull();
	});

	it('leaves the statuses roBrowser draws to it', () => {
		setRoBrowserStatusIds([86]);
		expect(playsStatus(86)).toBe(false);
		expect(playsStatus(1208)).toBe(true);
		// a status with no case of its own and no CEfstAction (the CSkillActionMgr default)
		expect(playsStatus(100000)).toBe(false);
		setRoBrowserStatusIds([]);
	});

	it("ends the body effects a cast launched when a status roBrowser draws goes off (Berserk's EF_REDBODY)", () => {
		// LK_BERSERK's cast (SkillUseEffect) and LK_AURABLADE's launch looping body effects; the client's
		// AM_STATUS_CHANGE off (EFST_BERSERK 107, EFST_AURABLADE 103) deletes them
		setRoBrowserStatusIds([103, 107]);
		const entity = { GID: 2000004, objecttype: 0, position: [10, 10, 0] };
		const target = actorFor(entity);
		target.LaunchEffect(EF.EF_REDBODY, null, 0);
		target.LaunchEffect(EF.EF_AURABLADE2, null, 0);
		clientStatusChange(entity, 107, 0, [], 0, true);
		expect(target.HasId(EF.EF_REDBODY)).toBe(false);
		expect(target.HasId(EF.EF_AURABLADE2)).toBe(true);
		clientStatusChange(entity, 103, 0, [], 0, true);
		expect(target.HasId(EF.EF_AURABLADE2)).toBe(false);
		setRoBrowserStatusIds([]);
	});
});
