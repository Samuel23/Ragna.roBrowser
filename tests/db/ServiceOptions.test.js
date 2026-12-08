import { describe, expect, it } from 'vitest';
import { applyMapMinEffect, parseGameSettings, serviceOption, setServiceOption } from 'Renderer/Effects/RagEffect/ServiceOptions.js';
import { TT } from 'Renderer/Effects/RagEffect/gen/TalkType.gen.js';

// ServiceOptions::LoadGameSettings: each OptionTbl entry's Default, flipped for IsServiceOption's ids

const SAMPLE = `OptionTbl = {
	[36] = {
		ID = TT_MIN_EFFECT_ON_OFF,
		Type = ONOFF,
		Default = false,
	},
	[37] = {
		ID = TT_SPRITEMABLE_ON_OFF,
		Type = ONOFF,
		Default = true,
	},
	[38] = {
		ID = TT_HIDE_FOOTPRINT_ON_OFF,
		Type = ONOFF,
		Default = false,
	},
	[39] = {
		ID = TT_NOT_A_REAL_OPTION,
		Default = true,
	},
}`;

describe('Service options', () => {
	it('reads each option default from GameSettings.lub', () => {
		const values = parseGameSettings(SAMPLE);
		expect(values.get(TT.TT_MIN_EFFECT_ON_OFF)).toBe(false);
		expect(values.get(TT.TT_SPRITEMABLE_ON_OFF)).toBe(true);
	});

	it('flips the default of the "hide" options (IsServiceOption)', () => {
		expect(parseGameSettings(SAMPLE).get(TT.TT_HIDE_FOOTPRINT_ON_OFF)).toBe(true);
	});

	it('skips names TalkType.h does not have', () => {
		expect(parseGameSettings(SAMPLE).size).toBe(3);
	});

	it("starts from the client GRF's defaults (compiled GameSettings.lub)", () => {
		expect(serviceOption(TT.TT_EFFECT_ON_OFF)).toBe(1);
		expect(serviceOption(TT.TT_QUAKE_ON_OFF)).toBe(1);
		expect(serviceOption(TT.TT_MIN_EFFECT_ON_OFF)).toBe(0);
		// Default = true, flipped (IsServiceOption)
		expect(serviceOption(TT.TT_HIDE_FOOTPRINT_ON_OFF)).toBe(0);
		// not listed
		expect(serviceOption(TT.TT_EX_SIT)).toBe(0);
	});

	it('takes a toggled value (/quake)', () => {
		setServiceOption(TT.TT_QUAKE_ON_OFF, false);
		expect(serviceOption(TT.TT_QUAKE_ON_OFF)).toBe(0);
		setServiceOption(TT.TT_QUAKE_ON_OFF, true);
		expect(serviceOption(TT.TT_QUAKE_ON_OFF)).toBe(1);
	});
});

describe('a siege map', () => {
	it("forces \"minimise effects\" on, and the next map gives the player's own value back", () => {
		const MIN = TT.TT_MIN_EFFECT_ON_OFF;
		setServiceOption(MIN, false);
		applyMapMinEffect(true);
		expect(serviceOption(MIN)).toBe(1);
		applyMapMinEffect(false);
		expect(serviceOption(MIN)).toBe(0);
		setServiceOption(MIN, true);
		applyMapMinEffect(false);
		expect(serviceOption(MIN)).toBe(1);
		setServiceOption(MIN, false);
	});
});
