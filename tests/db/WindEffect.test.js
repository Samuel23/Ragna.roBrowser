import { afterEach, describe, expect, it } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { EFFECT_TOOL_FUNCTIONS } from 'Renderer/Effects/RagEffect/EffectTool.js';
import { setRandSource } from 'Renderer/Effects/RagEffect/CppRuntime.js';

// CWindEffect (Effects/Skills/WindEffect.cpp) and SetWindEffectInfo (Script/LuaScript.cpp): the light rings a
// map's EffectTool script sets up (hero_out1's altar)

const WIND = 2343;
const vec = (x, y, z) => ({ x, y, z });

afterEach(() => {
	for (const effect of [...(effectLists.active.get(0) || [])]) {
		effectLists.Retire(effect);
	}
	effectLists.ClearIndexed();
	setRandSource(null);
});

function spawn() {
	setRandSource(() => 0);
	const effect = effectLists.Spawn(0, WIND, vec(10, 0, 20));
	effectLists.ClearIndexed();
	effectLists.Index(effect);
	return effect;
}

describe('Wind effect', () => {
	it('opens with the class defaults: 4 rings of 21 segments', () => {
		const effect = spawn();
		expect(effect.ringCount).toBe(4);
		expect(effect.particles).toHaveLength(84);
		expect(effect.particles[0].texture.name).toBe('effect\\cloud11.tga');
		expect(effect.particles[0].sourceBlend).toBe(5);
		expect(effect.particles[0].destinationBlend).toBe(7);
	});

	it('takes the script values; its position from the map centre', () => {
		const effect = spawn();
		const set = EFFECT_TOOL_FUNCTIONS.SetWindEffectInfo;
		set(0, 53, 5); // MSG_SET_NUMBER
		set(0, 6, 250, 0, 120, 255); // MSG_SET_COLOR: alpha, red, green, blue
		set(0, 8, 3); // MSG_SET_SIZE
		set(0, 18, 30); // MSG_SET_RISEANGLE: the band's width
		set(0, 21, 10); // MSG_SET_HEIGHT0
		set(0, 46, 0, 0); // MSG_SET_ROTATE_ANGLE
		set(0, 10, 'effect\\shine_y_01.bmp'); // MSG_SET_TEXTURE
		set(0, 0); // MSG_SET_INIT
		expect(effect.particles).toHaveLength(105);
		expect(effect.maxAlpha).toBe(250);
		expect([effect.red, effect.green, effect.blue]).toEqual([0, 120, 255]);
		expect(effect.particles[0].texture.name).toBe('effect\\shine_y_01.bmp');
		// rings spread over the height: ring r at height / (rings - 1) * r
		expect(effect.particles[21 * 4].animationParameter).toBe(10);
	});

	it('draws each segment from the last one, a band turning around its centre', () => {
		const effect = spawn();
		effect.particleScale = 2;
		effect.width = 30;
		// the particles take the size when made (Init)
		effect.ResetParticles();
		effect.OnProcess();
		const first = effect.particles[0];
		const second = effect.particles[1];
		// inner point at the radius, outer one the width further out and the width lower
		const inner = first.vertices[3];
		const outer = first.vertices[1];
		expect(Math.hypot(inner.x - 10, inner.z - 20)).toBeCloseTo(2, 4);
		expect(Math.hypot(outer.x - 10, outer.z - 20)).toBeCloseTo(32, 3);
		expect(outer.y - inner.y).toBeCloseTo(30, 4);
		// a segment starts where the last one ended
		expect(second.vertices[0]).toMatchObject({ x: outer.x, y: outer.y, z: outer.z });
		expect(second.vertices[2]).toMatchObject({ x: inner.x, y: inner.y, z: inner.z });
	});

	it('fades each ring in to its alpha and out again, one a frame', () => {
		const effect = spawn();
		effect.maxAlpha = 2;
		const particle = effect.particles[0];
		particle.alpha = 0;
		particle.animationState = 0;
		const alphas = [];
		for (let i = 0; i < 5; ++i) {
			effect.UpdateParticleAlpha(particle);
			alphas.push(particle.alpha);
		}
		expect(alphas).toEqual([1, 2, 1, 0, 1]);
	});
});
