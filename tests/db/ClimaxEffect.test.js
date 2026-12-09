import { describe, expect, it } from 'vitest';
import ClientEffectRenderer from 'Renderer/Effects/RagEffect/ClientEffectRenderer.js';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { bindEngine, vec3 } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import 'Renderer/Effects/RagEffect/RagEffect.js';

// CClimaxEffect::Open (ClimaxEffect.cpp) picks its bottom ring by the effect's level, which EffectLists::Spawn sets
// before Open: EFST_CLIMAX spawns EF_CLIMAX with the status's value
const owner = createEffectActor();
owner.render.accountId = 9;
bindEngine({ accountId: 9, actorByAid: aid => (aid === 9 ? owner : null) });

describe("Climax's bottom ring", () => {
	it('is loaded by the level the spawn gives (set before Open)', () => {
		const renderer = new ClientEffectRenderer({
			Inst: { effectID: EF.EF_CLIMAX, clientPosition: vec3(0, 0, 0), startTick: 0 },
			Init: { ownerAID: 9, frame: 5 }
		});
		expect(renderer.effect).not.toBeNull();
		expect(renderer.effect.effectLevel).toBe(5);
		expect(renderer.effect.particles[1].m_name).toMatch(/climax_bottom_5\.str$/);
		effectLists.Retire(renderer.effect);
	});
});
