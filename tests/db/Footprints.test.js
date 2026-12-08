import { afterEach, describe, expect, it } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { bindEngine, g_effectMgr, g_session, setHotkeyScript } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { updateFootprints } from 'Renderer/Effects/RagEffect/Footprints.js';
import { equipmentEffect } from 'Renderer/Effects/RagEffect/StatusChange.js';
import 'Renderer/Effects/RagEffect/RagEffect.js';

const AID = 2000004;

bindEngine({
	accountId: AID,
	actorByAid: () => null,
	// EffectLists, as RagEffectEngine binds it
	hasClientEffect: id => effectLists.HasAllocator(id),
	spawnClientEffect: (aid, id, position, sourceActor, frame, reuse, instance) =>
		effectLists.Spawn(aid, id, position, sourceActor, frame, reuse, instance),
	findClientEffect: (aid, id) => effectLists.Find(aid, id),
	retireClientEffect(aid, id, instance) {
		const effect = instance ? effectLists.FindInstance(aid, instance, id) : effectLists.Find(aid, id);
		if (effect) {
			effectLists.Retire(effect);
		}
	},
	retireClientEffectObject: effect => effectLists.Retire(effect),
	spawnEffect: () => null
});

/** a player entity: actorFor gives its actor, the account id its GID */
function player() {
	return { GID: AID, objecttype: 0, direction: 0, _effectState: 0, position: [0, 0, 0] };
}

/** a monster (rAthena's hateffect gives one to any unit) */
const MOB_GID = 110000001;
function monster() {
	return { GID: MOB_GID, objecttype: 5, direction: 0, _effectState: 0, position: [0, 0, 0] };
}

/** HatEffect_F's answers for the footprint ids 226 (png) and 228 (str), as the client's Lua gives them */
const HAT_EFFECT_F = {
	GetEffectType: { 226: [3], 228: [4], 1: [1], 5: [0], 9999: [-1] },
	GetHatEffectID: { 1: [0] },
	GetHatEfResName: { 5: ['hat/hat_effect.str'] },
	GetFootprintPngFile: { 226: ['Effect\\footprint0.png', 'Effect\\footprint1.png'] },
	GetFootprintPngScale: { 226: [5] },
	GetFootprintPngAplha: { 226: [250] },
	GetFootprintPngDuration: { 226: [10] },
	GetFootprintStride: { 226: [50], 228: [50] },
	GetFootprintStrFileBottom: { 228: ['bottom_l.str', 'bottom_r.str'] },
	GetFootprintStrFileTop: { 228: ['top_l.str', 'top_r.str'] },
	GetFootprintStrScale: { 228: [0.06, 0.15] },
	GetFootprintStrTopHeight: { 228: [0] },
	GetFootprintStrGap: { 228: [2] },
	IsFootprintStrAdjustAngle: { 228: [false] }
};

function hatEffectF(name, format, inputs) {
	const table = HAT_EFFECT_F[name];
	if (!table) {
		return null;
	}
	return table[inputs[0]] || [];
}

afterEach(() => {
	effectLists.active.clear();
	setHotkeyScript(null);
});

describe('CPc::UpdateFootprints', () => {
	function walk(kind, steps, runStartTick = 0) {
		const state = { counter: 0, position: { x: 0, y: 0, z: 0 } };
		const position = { x: 0, y: 0, z: 0 };
		const launched = [];
		for (let step = 1; step <= steps; step++) {
			position.x = step; // walking east, one unit a tick
			updateFootprints(state, position, kind, runStartTick, (at, id, life, angle) =>
				launched.push({ step, id, life, angle, x: at.x })
			);
		}
		return launched;
	}

	it('Chase Walk: EF_FOOT on the 12th update, EF_FOOT2 on the 24th, then again', () => {
		const launched = walk(1, 48);
		expect(launched.map(entry => [entry.step, entry.id])).toEqual([
			[12, EF.EF_FOOT],
			[24, EF.EF_FOOT2],
			[36, EF.EF_FOOT],
			[48, EF.EF_FOOT2]
		]);
		// LaunchDummyEffect for 333 frames, turned direction + 135 (east: 0), where the player is now
		expect(launched[0]).toMatchObject({ life: 333, angle: 135, x: 12 });
		expect(launched[1].x).toBe(24);
	});

	it('the angle follows the way walked', () => {
		const state = { counter: 0, position: { x: 0, y: 0, z: 0 } };
		const angles = [];
		for (let step = 1; step <= 12; step++) {
			updateFootprints(state, { x: 0, y: 0, z: step }, 1, 0, (at, id, life, angle) => angles.push(angle));
		}
		// north (dz > 0): cosine 0 is below g_cosTable[90] (float cos 90° is just above 0), so 91 + 135
		expect(angles).toEqual([226]);
	});

	it('standing still leaves no print', () => {
		const state = { counter: 0, position: { x: 3, y: 0, z: 3 } };
		const launched = [];
		for (let step = 0; step < 30; step++) {
			updateFootprints(state, { x: 3, y: 0, z: 3 }, 1, 0, () => launched.push(step));
		}
		expect(launched).toEqual([]);
	});

	it('Running: EF_FOOT3 / EF_FOOT4 every 7 updates, once the run is past its first 7 ticks', () => {
		expect(walk(2, 28, 7)).toEqual([]);
		const launched = walk(2, 28, 8);
		expect(launched.map(entry => [entry.step, entry.id])).toEqual([
			[7, EF.EF_FOOT3],
			[14, EF.EF_FOOT4],
			[21, EF.EF_FOOT3],
			[28, EF.EF_FOOT4]
		]);
	});
});

describe('CLuaScript::Call (g_session.m_hotkeyScript)', () => {
	it('writes the results to the output boxes', () => {
		setHotkeyScript(hatEffectF);
		const left = { v: null };
		const right = { v: null };
		expect(g_session.m_hotkeyScript.Call('GetFootprintPngFile', 'd>ss', 226, left, right)).toBe(true);
		expect([left.v, right.v]).toEqual(['Effect\\footprint0.png', 'Effect\\footprint1.png']);
	});

	it('leaves them as they are for a function the script does not answer, or with no script', () => {
		const position = { v: 7 };
		expect(g_session.m_hotkeyScript.Call('GetHatEfPosX', 'd>l', 1, position)).toBe(false);
		setHotkeyScript(hatEffectF);
		expect(g_session.m_hotkeyScript.Call('GetHatEfPosX', 'd>l', 1, position)).toBe(false);
		expect(position.v).toBe(7);
	});
});

describe('a costume\'s footprints (ZC_EQUIPMENT_EFFECT)', () => {
	it('spawns CFootprintEffect for a png footprint id, as one kept instance, and ends it', () => {
		setHotkeyScript(hatEffectF);
		const entity = player();
		equipmentEffect(entity, 226, true);
		const effect = effectLists.FindInstance(AID, 226, EF.EF_FOOTPRINT);
		expect(effect).toBeTruthy();
		expect(effect.retained).toBe(1);
		expect(effect.textures).toEqual({ first: 'Effect\\footprint0.png', second: 'Effect\\footprint1.png' });
		expect(effect.stepDistance).toBe(50);
		// SetEffectInstance again: EffectLists::Spawn gives none for an instance already there
		expect(g_effectMgr.Spawn(AID, EF.EF_FOOTPRINT, { x: 0, y: 0, z: 0 }, 0, -1, 0, 226)).toBe(null);
		expect(effectLists.active.get(AID).filter(e => e.id === EF.EF_FOOTPRINT).length).toBe(1);

		equipmentEffect(entity, 226, false);
		expect(effectLists.FindInstance(AID, 226, EF.EF_FOOTPRINT)).toBe(null);
	});

	it('spawns CFootprintStrEffect for a str footprint id with HatEffect_F\'s files and sizes', () => {
		setHotkeyScript(hatEffectF);
		const entity = player();
		equipmentEffect(entity, 228, true);
		const effect = effectLists.FindInstance(AID, 228, EF.EF_FOOTPRINT_STR);
		expect(effect).toBeTruthy();
		expect(effect.bottomFiles).toEqual({ first: 'bottom_l.str', second: 'bottom_r.str' });
		expect(effect.topFiles).toEqual({ first: 'top_l.str', second: 'top_r.str' });
		expect([effect.bottomScale, effect.topScale, effect.footGap, effect.adjustAngle]).toEqual([0.06, 0.15, 2, false]);
	});

	it('draws nothing while HatEffect_F answers nothing (GetEffectType 0, and no allocator for the id)', () => {
		const entity = player();
		equipmentEffect(entity, 226, true);
		expect(effectLists.active.get(AID) || []).toEqual([]);
	});

	it('draws a type 0 hat effect as its CEZ2STRScreenEffect (id + EF_HAT_EFFECT_BASE), on the head', () => {
		setHotkeyScript(hatEffectF, id => id === 5);
		const entity = player();
		equipmentEffect(entity, 5, true);
		const effect = effectLists.Find(AID, 5 + EF.EF_HAT_EFFECT_BASE);
		expect(effect).toBeTruthy();
		expect(effect.headAttached).toBe(1);
		equipmentEffect(entity, 5, false);
		expect(effectLists.Find(AID, 5 + EF.EF_HAT_EFFECT_BASE)).toBe(null);
	});

	it('draws nothing for an id HatEffect_F does not know, or a type 1 id without an EF effect', () => {
		setHotkeyScript(hatEffectF, () => false);
		const entity = player();
		equipmentEffect(entity, 9999, true);
		equipmentEffect(entity, 1, true);
		expect(effectLists.active.get(AID) || []).toEqual([]);
	});

	it('draws a monster\'s, as a player\'s', () => {
		setHotkeyScript(hatEffectF, id => id === 5);
		const entity = monster();
		equipmentEffect(entity, 5, true);
		equipmentEffect(entity, 228, true);
		expect(effectLists.Find(MOB_GID, 5 + EF.EF_HAT_EFFECT_BASE)).toBeTruthy();
		expect(effectLists.FindInstance(MOB_GID, 228, EF.EF_FOOTPRINT_STR)).toBeTruthy();
		equipmentEffect(entity, 5, false);
		equipmentEffect(entity, 228, false);
		expect(effectLists.active.get(MOB_GID) || []).toEqual([]);
	});
});
