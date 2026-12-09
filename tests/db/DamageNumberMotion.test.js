import { describe, expect, it } from 'vitest';
import { numberDrift, numberPosition } from 'Renderer/Effects/Damage.js';
import GraphicsSettings from 'Preferences/Graphics.js';

// CMsgEffect::OnProcess (MsgEffect.cpp), MET_NUMBER: MsgEffectDriftDirection / MsgEffectDriftStepped

describe('Damage number motion', () => {
	it("drifts by the owner's facing ((direction + 4) * 45, server directions)", () => {
		GraphicsSettings.damageMotion = 0;
		// roBrowser direction 0 is the server's 4 (south): client angle 0
		expect(numberDrift({ direction: 0 })).toEqual([-0.8, 0.8]);
		// 2 is the server's 2 (west): angle 270
		expect(numberDrift({ direction: 2 })).toEqual([0.8, 0.8]);
		// 4 is the server's 0 (north): angle 180
		expect(numberDrift({ direction: 4 })).toEqual([0.8, -0.8]);
		// 6 is the server's 6 (east): angle 90
		expect(numberDrift({ direction: 6 })).toEqual([-0.8, -0.8]);
	});

	it('keeps a packet-set facing unwrapped: server directions 4..7 give 360..495, +x +z', () => {
		GraphicsSettings.damageMotion = 0;
		// server 4..7 (roBrowser 0, 7, 6, 5): past every quadrant test
		for (const direction of [0, 7, 6, 5]) {
			expect(numberDrift({ direction, _facingFromPacket: true })).toEqual([0.8, 0.8]);
		}
		// server 0 and 1 (180, 225), 2 and 3 (270, 315): as wrapped
		expect(numberDrift({ direction: 4, _facingFromPacket: true })).toEqual([0.8, -0.8]);
		expect(numberDrift({ direction: 3, _facingFromPacket: true })).toEqual([0.8, -0.8]);
		expect(numberDrift({ direction: 2, _facingFromPacket: true })).toEqual([0.8, 0.8]);
		expect(numberDrift({ direction: 1, _facingFromPacket: true })).toEqual([0.8, 0.8]);
	});

	it('rises 2 units a frame less frames / 30 from 12 above the owner, peaking at frame 30', () => {
		const damage = { entity: { position: [100, 200, 3] }, drift: [0.8, -0.8], baseZ: 3 };
		const at = frames => {
			const out = new Float32Array(3);
			numberPosition(damage, frames, out);
			return out;
		};
		// frame 0: 3 client units out, 8/3 up (a cell is 5 units)
		expect(at(0)[0]).toBeCloseTo(100 + 2.4 / 5);
		expect(at(0)[1]).toBeCloseTo(200 - 2.4 / 5);
		expect(at(0)[2]).toBeCloseTo(3 + 8 / 3 / 5);
		// the top of the arc: 30 + 8/3 units up
		expect(at(30)[2]).toBeCloseTo(3 + (30 + 8 / 3) / 5);
		expect(at(29)[2]).toBeLessThan(at(30)[2]);
		expect(at(31)[2]).toBeLessThan(at(30)[2]);
		// 0.8 units a 3 frames sideways
		expect(at(60)[0] - at(0)[0]).toBeCloseTo((0.8 * 20) / 5);
	});
});
