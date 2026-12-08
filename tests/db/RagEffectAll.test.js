import { afterEach, describe, expect, it } from 'vitest';
import RagEffect, { ragEffectIds } from 'Renderer/Effects/RagEffect/RagEffect.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { clearQueues, pendingTriangles } from 'Renderer/Effects/RagEffect/PrimRenderQueue.js';
import { unportedCalls, bindEngine } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { bindSpriteLoader } from 'Renderer/Effects/RagEffect/SpriteResource.js';

// Every effect id the converted CRagEffect::OnProcess* handles (gen/RagEffect.gen.js)
// runs from its first tick to its end without throwing.

const NAMES = Object.fromEntries(Object.entries(EF).map(([name, id]) => [id, name]));

/** ids that read the EZ2 .str resource they load in Init; roBrowser plays those with StrEffect */
const NEEDS_STR = new Set([EF.EF_SHOCKWAVE, EF.EF_SHOCKWAVE2]);

/** ticks to run: map and status effects loop until removed */
const MAX_TICKS = 300;

function triangleCount() {
	return Object.values(pendingTriangles()).reduce((sum, queue) => sum + queue.length, 0);
}

// sprite files never come in here: effect objects that ask for one keep waiting for it
bindSpriteLoader(
	() => {},
	() => null,
	() => null
);

/** effects launched from inside the one running (CGameActor::LaunchEffect), as EffectManager plays them */
let spawned = [];
bindEngine({
	spawnEffect(owner, effectId, deltaPos) {
		const effect = new RagEffect(owner || createEffectActor(), effectId, deltaPos);
		spawned.push(effect);
		return effect;
	}
});

function run(id, drawEvery = 1) {
	const parent = createEffectActor();
	Object.assign(parent.render.position, { x: 100, y: 0, z: 100 });
	spawned = [];
	const effect = new RagEffect(parent, id);
	let ticks = 0;
	let triangles = 0;
	let sprites = false;
	while (ticks < MAX_TICKS && effect.tick()) {
		spawned = spawned.filter(child => child.tick());
		const all = [effect, ...spawned];
		// sprites load from the game files, which tests do not have: they draw nothing here
		sprites ||= all.some(e => !!e.render.sprName || e.state.primList.some(prim => !!prim.render.sprName));
		if (++ticks % drawEvery === 0) {
			clearQueues();
			all.forEach(e => e.draw());
			triangles = Math.max(triangles, triangleCount());
		}
	}
	return { ticks, triangles, sprites };
}

afterEach(() => clearQueues());

describe('converted CRagEffect', () => {
	it('handles more than a thousand effect ids', () => {
		expect(ragEffectIds(true).length).toBeGreaterThan(1000);
	});

	it('runs every converted effect id to its end', () => {
		const warn = console.warn;
		console.warn = () => {}; // stubs of unconverted client functions warn once
		const failed = [];
		let drawn = 0;
		try {
			for (const id of ragEffectIds(true)) {
				if (NEEDS_STR.has(id)) {
					continue;
				}
				try {
					drawn += run(id, 5).triangles > 0 ? 1 : 0;
				} catch (error) {
					failed.push(`${NAMES[id] || id}: ${error.message}`);
				}
			}
		} finally {
			console.warn = warn;
		}
		expect(failed).toEqual([]);
		// effects drawn with 3D primitives (the rest use sprites or screen space)
		expect(drawn).toBeGreaterThan(500);
	}, 120000);

	// what the played ids draw is checked against the game by RagEffectCapture.test.js (the replay of the
	// game's own capture); many draw a .str or a sprite this test cannot load
	it('plays only ids that call no stub', () => {
		const played = ragEffectIds();
		expect(played.length).toBeGreaterThan(900);
		const bad = [];
		for (const id of played) {
			const unported = unportedCalls();
			run(id, 5);
			if (unportedCalls() !== unported) {
				bad.push(NAMES[id] || id);
			}
		}
		expect(bad).toEqual([]);
	}, 60000);

	it('draws the 3D primitives of a few known effects', () => {
		for (const id of [EF.EF_BARRIER, EF.EF_WARPZONE, EF.EF_HEAL]) {
			expect(run(id).triangles, NAMES[id]).toBeGreaterThan(0);
		}
	});
});
