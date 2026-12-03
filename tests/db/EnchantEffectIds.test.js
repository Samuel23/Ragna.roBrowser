import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import EffectConst from 'DB/Effects/EffectConst.js';

// Enchant UI effect ids follow the official client's EffectTypes.h.
// 1873-1883 belong to the trap effects (EF_DEEP_BLIND_TRAP_CAST = 1873 ...),
// so the enchant UI art must not be listed there.

const tableSource = readFileSync(join(process.cwd(), 'src', 'DB', 'Effects', 'EffectTable.js'), 'utf8').replace(
	/\r\n/g,
	'\n'
);
const rowComment = id => {
	const start = tableSource.indexOf(`\n\t${id}: [`);
	if (start < 0) {
		return null;
	}
	return tableSource.slice(start, start + 200).match(/\/\/ (EF_\w+)/)?.[1] ?? null;
};

describe('enchant effect ids', () => {
	it('match the official client enum', () => {
		expect(EffectConst.EF_UI_ENCHANT_INTRO_YELLOW).toBe(2311);
		expect(EffectConst.EF_UI_ENCHANT_SUCCESS).toBe(2312);
		expect(EffectConst.EF_UI_ENCHANT_FAIL).toBe(2313);
		expect(EffectConst.EF_UI_ENCHANT_INTRO_BLUE).toBe(2314);
		expect(EffectConst.EF_UI_LEVELUP_SUCCESS).toBe(2315);
		expect(EffectConst.EF_UI_LEVELUP_FAIL).toBe(2316);
		expect(EffectConst.EF_UI_ENCHANT_INTRO_GREEN).toBe(2317);
		expect(EffectConst.EF_UI_RESET_SUCCESS).toBe(2318);
		expect(EffectConst.EF_UI_RESET_FAIL).toBe(2319);
		expect(EffectConst.EF_GRADE_ENCHANT_INTRO).toBe(1607);
		expect(EffectConst.EF_GRADE_ENCHANT_SUCCESS).toBe(1608);
		expect(EffectConst.EF_GRADE_ENCHANT_FAILED).toBe(1609);
	});

	it('keeps the enchant art rows on the official ids', () => {
		for (const name of [
			'EF_UI_ENCHANT_INTRO_YELLOW',
			'EF_UI_RESET_FAIL',
			'EF_GRADE_ENCHANT_INTRO',
			'EF_GRADE_ENCHANT_FAILED'
		]) {
			expect(rowComment(EffectConst[name])).toBe(name);
		}
	});

	it('leaves the trap ids 1873-1883 free of enchant rows', () => {
		for (let id = 1873; id <= 1883; id++) {
			expect(rowComment(id)).toBeNull();
			expect(Object.values(EffectConst)).not.toContain(id);
		}
	});
});
