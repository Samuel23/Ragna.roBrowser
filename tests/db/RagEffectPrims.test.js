import { afterEach, describe, expect, it } from 'vitest';
import EffectTable from 'DB/Effects/EffectTable.js';
import RagEffect from 'Renderer/Effects/RagEffect/RagEffect.js';
import { EF, LIFETIME, PP } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { clientSine, clientCosine, getRadian, Matrix, forward, vec3 } from 'Renderer/Effects/RagEffect/ClientMath.js';
import { makeArgb } from 'Renderer/Effects/RagEffect/EffectPrimitive.js';
import { pendingTriangles, clearQueues, STRIDE } from 'Renderer/Effects/RagEffect/PrimRenderQueue.js';
import { viewport, cameraView } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { toClientUnits, createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';

// The port of the official client's CRagEffect / CEffectPrim (Ragexe 2026-02-19,
// rodecomp Contents/Effects/Core/RagEffect.cpp and Contents/Effects/Primitives).

const parentAt = (x, y, z) => {
	const actor = createEffectActor();
	Object.assign(actor.render.position, { x, y, z });
	return actor;
};

afterEach(() => clearQueues());

describe('client math', () => {
	it('looks angles up in whole degrees, as the client tables do', () => {
		expect(clientSine(90)).toBeCloseTo(1, 5);
		expect(clientCosine(180)).toBeCloseTo(-1, 5);
		expect(clientSine(30.9)).toBe(clientSine(30));
		expect(getRadian(180)).toBeCloseTo(3.141592, 5);
	});

	it('keeps the client indexing of negative angles (table[361 + angle])', () => {
		// -90 reads entry 271: the sine of 271 degrees, not of -90
		expect(clientSine(-90)).toBeCloseTo(Math.sin((271 / 180) * 3.141592), 5);
	});

	it('moves along the z axis of a matrix (Forward)', () => {
		const m = new Matrix().makeYRotation(getRadian(90));
		const out = forward(vec3(), 10, m.values);
		expect(out.x).toBeCloseTo(10, 4);
		expect(out.z).toBeCloseTo(0, 4);
	});
});

describe('primitive colour', () => {
	it('packs a float alpha and channels as 0xAARRGGBB', () => {
		expect(makeArgb(254, 255, 255, 255)).toBe(0xfeffffff);
		expect(makeArgb(100.7, 1, 2, 3)).toBe(0x64010203);
	});
});

describe('units', () => {
	it('puts a roBrowser cell position in client units: 5 a cell, y down', () => {
		expect(toClientUnits([10, 20, 1])).toEqual({ x: 52.5, y: -5, z: 102.5 });
	});
});

describe('EF_BARRIER (63)', () => {
	it('plays through the RAG row, as no row is written for it', () => {
		expect(EffectTable[EF.EF_BARRIER]).toEqual([{ type: 'RAG', attachedEntity: true }]);
	});

	it('lives its client lifetime and launches one sphere on its first tick', () => {
		expect(LIFETIME.get(EF.EF_BARRIER)).toBe(250);
		const effect = new RagEffect(parentAt(100, -20, 50), EF.EF_BARRIER);
		expect(effect.tick()).toBe(true);
		const [sphere] = effect.state.primList;
		expect(effect.state.primList).toHaveLength(1);
		expect(sphere.state.count).toBe(PP.PP_3DSPHERE);
		expect(sphere.state).toMatchObject({ radius: 13.5, longitude: 2, alpha: 100, duration: 250 });
		// centred 10 units above the target
		expect(sphere.render.position).toEqual({ x: 100, y: -30, z: 50 });
		expect(sphere.state.argb >>> 24).toBe(100);

		// OnProcess ends the master on the tick its count reaches the lifetime: the 250th
		let ticks = 1;
		while (effect.tick()) {
			ticks++;
		}
		expect(ticks + 1).toBe(250);
		expect(effect.state.primList).toHaveLength(0);
	});

	it('draws the sphere as 5 bands of 10 quads, alpha blended', () => {
		const effect = new RagEffect(parentAt(0, 0, 0), EF.EF_BARRIER);
		effect.tick();
		effect.draw();
		const queues = pendingTriangles();
		expect(queues.alpha).toHaveLength(100);
		expect(queues.additive).toHaveLength(0);
		// every vertex, projected to the screen, comes from the sphere of radius
		// 13.5 around (0, -10, 0): the default view looks along +z from 300 units back
		const screen = viewport();
		const back = cameraView().values[11];
		for (const entry of queues.alpha) {
			for (let i = 0; i < 3; ++i) {
				const o = i * STRIDE;
				const depth = 1 / entry.data[o + 3];
				const x = ((entry.data[o] - screen.centerX) / screen.scaleX) * depth;
				const y = ((entry.data[o + 1] - screen.centerY) / screen.scaleY) * depth + 10;
				const z = depth - back;
				expect(Math.hypot(x, y, z)).toBeCloseTo(13.5, 2);
			}
		}
	});
});
