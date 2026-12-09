import { afterEach, describe, expect, it } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { g_ez2strEffectMgr } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import Ez2streffect from 'DB/Effects/Ez2EffectData.js';
import 'Renderer/Effects/RagEffect/RagEffect.js';
import { bareTextureName } from 'Renderer/Effects/RagEffect/EZeffectResource.js';

// CEZ2STREffectMgr::Load (EffectResourceSwitcher.cpp) over ez2streffect.bson's records, and CEZ2STREffectEx

const RECORDS = {
	ice_hit: { FilePath: 'ALITEA\ice_hit\ice_hit.str', PosX: 0, PosY: 6, IsInfinite: false, QuakeDelay: -1, StartDelayTime: 0, SoundPath: '' },
	Chop_Chop: { FilePath: 'SUMMONER\chop_chop\chop_chop.str', PosX: 0, PosY: 10, IsInfinite: true, QuakeDelay: -1, StartDelayTime: 32, SoundPath: 'effect\chop.wav' },
	abyss_flame: { FilePath: 'ABYSS_CHASER\abyss_flame.str', PosX: 1, PosY: 2, IsFloor: true, IsToGround: true, QuakeDelay: 5, StartDelayTime: 0, SoundPath: '' },
	empty: { FilePath: '', QuakeDelay: -1 }
};

afterEach(() => {
	for (const key of Object.keys(Ez2streffect)) {
		delete Ez2streffect[key];
	}
	for (const list of [...effectLists.active.values()]) {
		for (const effect of [...list]) {
			effectLists.Retire(effect);
		}
	}
});

describe('CEZ2STREffectMgr', () => {
	it('numbers the named effects in the byte order of their names, from 10000', () => {
		Object.assign(Ez2streffect, RECORDS);
		// "Chop_Chop" < "abyss_flame" < "ice_hit" (upper case first); the record without a file has no id
		expect(g_ez2strEffectMgr.EffectId('chop_chop')).toBe(10000);
		expect(g_ez2strEffectMgr.EffectId('ABYSS_FLAME')).toBe(10001);
		expect(g_ez2strEffectMgr.EffectId('ice_hit')).toBe(10002);
		expect(g_ez2strEffectMgr.EffectId('empty')).toBe(-1);
		expect(g_ez2strEffectMgr.EffectIds()).toEqual([10000, 10001, 10002]);
	});

	it('keeps each record as the client reads it', () => {
		Object.assign(Ez2streffect, RECORDS);
		const info = g_ez2strEffectMgr.FindById(10001);
		expect(info.name).toBe('ABYSS_CHASER\abyss_flame.str');
		expect([info.offsetX, info.offsetY, info.delay, info.interval]).toEqual([1, 2, 5, 0]);
		// IsFloor (2) and IsToGround (16)
		expect(info.flags).toBe(18);
		expect(g_ez2strEffectMgr.FindById(10000).flags).toBe(1);
	});

	it('plays a named effect through CEZ2STREffectEx', () => {
		Object.assign(Ez2streffect, RECORDS);
		expect(effectLists.HasAllocator(10002)).toBe(true);
		expect(effectLists.HasAllocator(10003)).toBe(false);
		const effect = effectLists.Spawn(0, 10000, { x: 0, y: 0, z: 0 });
		expect(effect).not.toBeNull();
		// IsInfinite: kept, looping; StartDelayTime 32: two frames before its sound
		expect(effect.retained).toBe(1);
		expect(effect.emitter.m_loop).toBe(1);
		expect(effect.frameStep).toBe(2);
	});

	it("holds a named effect with SetDelay, moving its sound to the frame it starts on (CEffect::SetEventFrame)", () => {
		Object.assign(Ez2streffect, RECORDS);
		const effect = effectLists.Spawn(0, 10000, { x: 0, y: 0, z: 0 });
		const sound = effect.events.find(event => event.kind === 0);
		expect(sound).toBeDefined();
		effect.SetDelay(340);
		expect(effect.emitter.m_delay).toBe(340);
		expect(effect.frameStep).toBe(21);
		expect(sound.frame).toBe(22);
		// without a sound there is nothing to move
		const silent = effectLists.Spawn(0, 10002, { x: 0, y: 0, z: 0 });
		expect(() => silent.SetDelay(100)).not.toThrow();
	});
});

describe('CEZeffectRes over a cached parse', () => {
	it("drops the folder StrEffect's parse put in front of the texture names, which the particle's prefix adds", () => {
		const folder = 'imperial_guard\\ig_radiant_spear\\radiant_spear_leftdown\\';
		expect(
			bareTextureName(
				'data\\texture\\effect\\IMPERIAL_GUARD/IG_RADIANT_SPEAR/radiant_spear_leftdown/rad_cross_01.bmp',
				folder
			)
		).toBe('rad_cross_01.bmp');
		expect(bareTextureName('data\\texture\\effect\\rad_cross_01.bmp', folder)).toBe('rad_cross_01.bmp');
		expect(bareTextureName('data\\texture\\effect\\sub\\a.bmp', '')).toBe('sub\\a.bmp');
	});
});
