import { describe, expect, it } from 'vitest';
import EffectTable from 'DB/Effects/EffectTable.js';
import EC from 'DB/Effects/EffectConst.js';
import { drawsVerified, ragEffectIds } from 'Renderer/Effects/RagEffect/RagEffect.js';
import { CLIENT_EFFECT_IDS } from 'Renderer/Effects/RagEffect/ClientEffect.js';

// the bard and dancer songs: roBrowser's SongEffect draws them
const SONGS = Array.from({ length: EC.EF_BOTTOM_SERVICEFORYOU - EC.EF_BOTTOM_DISSONANCE + 1 }, (_, i) => EC.EF_BOTTOM_DISSONANCE + i);

describe('EffectTable: the client\'s own effect code first, roBrowser\'s rows as fallback', () => {
	it('plays every id whose replay drew what the client draws as the client\'s CRagEffect', () => {
		const verified = ragEffectIds().filter(id => drawsVerified(id) && !SONGS.includes(id));
		expect(verified.length).toBeGreaterThan(900);
		for (const id of verified) {
			expect(EffectTable[id], `id ${id}`).toHaveLength(1);
			expect(EffectTable[id][0].type, `id ${id}`).toBe('RAG');
		}
	});

	it('keeps roBrowser\'s row of such an id as its fallback', () => {
		// Magnum Break: roBrowser had a row of its own
		const [row] = EffectTable[EC.EF_MAGNUMBREAK];
		expect(row.type).toBe('RAG');
		expect(row.fallback.length).toBeGreaterThan(0);
		expect(row.fallback.every(fallback => fallback.type !== 'RAG' && fallback.type !== 'CEFFECT')).toBe(true);
	});

	it('plays the ported CEffect family ids with their class, roBrowser\'s row kept as fallback', () => {
		for (const id of CLIENT_EFFECT_IDS) {
			expect(EffectTable[id][0].type, `id ${id}`).toBe('CEFFECT');
		}
		expect(EffectTable[EC.EF_HEAL][0].fallback.length).toBeGreaterThan(0);
	});

	it('keeps roBrowser\'s row where the client matched only drawing nothing (Soul Strike waits for a target)', () => {
		expect(drawsVerified(EC.EF_SOULSTRIKE)).toBe(false);
		expect(EffectTable[EC.EF_SOULSTRIKE][0].type).not.toBe('RAG');
	});

	it('leaves the bard and dancer songs to roBrowser\'s SongEffect (Songs.js)', () => {
		for (const id of SONGS) {
			for (const row of EffectTable[id] || []) {
				expect(row.type, `id ${id}`).not.toBe('RAG');
			}
			expect(EffectTable[`${id}_ground`][0].type, `${id}_ground`).toBe('FUNC');
		}
	});

	it('leaves roBrowser\'s rows for the converted ids not verified', () => {
		const verified = new Set(ragEffectIds());
		const unverified = ragEffectIds(true).filter(id => !verified.has(id) && !CLIENT_EFFECT_IDS.includes(id));
		expect(unverified.length).toBeGreaterThan(0);
		for (const id of unverified) {
			for (const row of EffectTable[id] || []) {
				expect(row.type, `id ${id}`).not.toBe('RAG');
			}
		}
	});
});
