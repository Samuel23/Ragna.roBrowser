import { describe, expect, it } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { bindEngine, vec3 } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import 'Renderer/Effects/RagEffect/RagEffect.js';

// CStormCannonEffect (StormCannonEffect.cpp): from the caster toward the target at 1.7 a frame, fading once past it
const target = createEffectActor();
target.render.accountId = 7;
target.render.position.x = 34;
bindEngine({ accountId: 1, actorByAid: aid => (aid === 7 ? target : null) });

describe("Storm Cannon's whirlwind", () => {
	it('travels to the target and fades there (its position written through the CEffect accessor)', () => {
		const effect = effectLists.Spawn(0, EF.EF_STORM_CANNON, vec3(0, 0, 0), 7);
		expect(effect).not.toBeNull();
		for (let i = 0; i < 10; ++i) {
			effect.OnProcess();
		}
		expect(effect.position[0]).toBeCloseTo(17, 3);
		expect(effect.IsAlive()).toBe(true);
		let frames = 10;
		while (effect.IsAlive() && frames < 200) {
			effect.OnProcess();
			++frames;
		}
		// past the target on the 20th frame (in float), then 26 frames of fade (255 by 10)
		expect(frames).toBe(45);
		effectLists.Retire(effect);
	});
});
