import { describe, expect, it } from 'vitest';
import EffectTable from 'DB/Effects/EffectTable.js';
import Generated from 'DB/Effects/Ez2EffectTableGenerated.js';

// Numeric effect ids the client (Ragexe 2026-02-19) draws as one EZ2 STR file,
// generated from CEZ2STRScreenEffect::InitParticle / InitEvents by
// roBrowser-rodecomp/tools/gen_ez2_effect_table.py.

describe('generated EZ2 effect rows', () => {
	it('fill the ids EffectTable has no row for', () => {
		// EF_ABYSS_DAGGER: Load() of a file in its own folder, min_ beside it
		expect(EffectTable[1966]).toBe(Generated[1966]);
		expect(EffectTable[1966]).toEqual([
			{
				type: 'STR',
				file: 'abyss_dagger/abyss_dagger/abyss_dagger',
				texturePath: 'abyss_dagger/abyss_dagger/',
				min: 'abyss_dagger/abyss_dagger/min_abyss_dagger',
				attachedEntity: true,
				wav: 'effect/ABC_ABYSS_DAGGER'
			}
		]);
	});

	it('leave the hand-written rows in place', () => {
		// EF_POTION1 is written by hand
		expect(Generated[204]).toBeDefined();
		expect(EffectTable[204]).not.toBe(Generated[204]);
	});

	it('keep a minimal file in another folder with its own textures', () => {
		// EF_NEW_COUNTER_SLASH: if (TT_MIN_EFFECT_ON_OFF) Open("mineffect\\...") else Open("...")
		const [row] = Generated[1392];
		expect(row).toMatchObject({
			file: 'new_counter_slash/new_counter_slash/new_counter_slash',
			texturePath: 'new_counter_slash/new_counter_slash/',
			min: 'mineffect/new_counter_slash/new_counter_slash/new_counter_slash',
			minTexturePath: 'mineffect/new_counter_slash/new_counter_slash/'
		});
	});

	it('pick a random file where the client does', () => {
		// EF_PNEUMA: Pneuma%d.str with rand() % 3 + 1
		expect(Generated[141]).toEqual([{ type: 'STR', file: 'Pneuma%d', rand: [1, 3], attachedEntity: true }]);
	});

	it('play every sound of the effect, at its frame', () => {
		// EF_LORD_OF_VERMILLION_VISUAL: hunter_blastmine again at frame 10 (1/60 s each)
		const rows = Generated[1162];
		expect(rows[0]).toMatchObject({ type: 'STR', wav: 'effect/wizard_meteo' });
		expect(rows.slice(1).every(row => row.type === 'SOUND')).toBe(true);
		expect(rows[2]).toMatchObject({ wav: 'effect/hunter_blastmine', delayWav: 167 });
	});

	it('keep Korean file names in the client encoding', () => {
		// EF_POTION5: 파란포션.str, effect\흡기.wav (CP949)
		expect(Generated[208][0]).toMatchObject({
			file: '\xc6\xc4\xb6\xf5\xc6\xf7\xbc\xc7',
			wav: 'effect/\xc8\xed\xb1\xe2'
		});
	});
});
