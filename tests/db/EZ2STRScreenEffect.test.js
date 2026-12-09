import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectLists } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { EFFECT_LISTS_CLASSES } from 'Renderer/Effects/RagEffect/gen/EffectListsIds.gen.js';
import {
	bindEngine,
	cameraView,
	g_renderer,
	pendingResources,
	setRandSource,
	viewport
} from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
// registers EffectLifetime and the other free functions the classes call
import 'Renderer/Effects/RagEffect/RagEffect.js';
import { fetchFile } from './EffectCaptureCompare.js';

// CEZ2STRScreenEffect (EZ2STREffect.cpp), converted with tools/cpp2js: a sample of its 1,047 ids on a
// character, with their .str from the remote client, ticked and drawn. Each submits quads (nothing throws on
// the way: the actor methods the head offset asks, the .str textures, the screen projection).

const AID = 2000003;
const IDS = EFFECT_LISTS_CLASSES.CEZ2STRScreenEffect;
// every 25th id, and a few checked side by side with the client
const SAMPLE = [...new Set([...IDS.filter((_, index) => index % 25 === 0), 141, 1034, 1001])];
const drawn = [];

afterEach(() => {
	for (const list of [...effectLists.active.values()]) {
		for (const effect of [...list]) {
			effectLists.Retire(effect);
		}
	}
	effectLists.ClearIndexed();
	setRandSource(null);
});

describe('CEZ2STRScreenEffect', () => {
	const actor = createEffectActor();
	actor.entity = { _job: 4054, objecttype: 0 };
	Object.assign(actor.render.position, { x: 777.5, y: -41.25, z: 1172.5 });
	actor.render.isCharacter = 1;
	actor.render.accountId = AID;

	for (const id of SAMPLE) {
		it(`plays effect ${id}`, async () => {
			bindEngine({
				player: actor,
				accountId: AID,
				actorByAid: aid => (aid === AID ? actor : null),
				loadFile: (file, onload, onerror) => fetchFile(file).then(onload, onerror)
			});
			// a camera behind and above the actor, as hero_out1's
			cameraView().values.set([1, 0, 0, 0, 0.7071, 0.7071, 0, -0.7071, 0.7071, -777.5, 857.5, -771.4]);
			Object.assign(viewport(), { width: 1024, height: 768, centerX: 512, centerY: 384, scaleX: 3889, scaleY: 3889 });
			let seed = 1;
			setRandSource(() => (seed = (seed * 1103515245 + 12345) & 0x7fff));
			let effect = effectLists.Spawn(AID, id, { x: 777.5, y: -41.25, z: 1172.5 });
			expect(effect).toBeTruthy();
			await Promise.all(pendingResources());
			// the client has the .str from the start: spawn again now that it is in
			effectLists.Retire(effect);
			effect = effectLists.Spawn(AID, id, { x: 777.5, y: -41.25, z: 1172.5 });
			let submitted = 0;
			const submit = g_renderer.Submit;
			g_renderer.Submit = function (primitive, flags) {
				submitted++;
				return submit.call(this, primitive, flags);
			};
			try {
				for (let frame = 0; frame < 90 && effect.IsAlive(); ++frame) {
					effect.Update(AID);
					effect.UpdateVisibility();
				}
			} finally {
				g_renderer.Submit = submit;
			}
			if (effect.particle && effect.particle.m_res) {
				expect(submitted).toBeGreaterThan(0);
				drawn.push(id);
			}
		});
	}

	it('drew most of them (their .str found)', () => {
		expect(drawn.length).toBeGreaterThan(SAMPLE.length * 0.6);
		expect(drawn).toContain(1034);
	});
});

// EffectLists::Spawn hands back a retained effect that is running: a second renderer for it (a status sent
// again) must not tick it too, or the Dragonic Aura buff plays twice as fast after a recast
describe('a retained effect spawned again', () => {
	it('keeps one renderer ticking it', async () => {
		const { default: ClientEffectRenderer } = await import('Renderer/Effects/RagEffect/ClientEffectRenderer.js');
		const params = () => ({
			Init: { ownerAID: AID },
			Inst: { effectID: 1726, startTick: 0, clientPosition: { x: 0, y: 0, z: 0 } }
		});
		const first = new ClientEffectRenderer(params());
		const second = new ClientEffectRenderer(params());
		expect(first.effect).toBeTruthy();
		expect(second.spawned).toBe(first.effect);
		expect(second.effect).toBe(null);
		expect(second.needCleanUp).toBe(true);
		second.free();
		expect(first.effect.retiredFromList).toBeFalsy();
		first.free();
	});
});

// EffectLists::Render walks a std::map keyed by actor: ascending ids, a map point's effects (actor 0) first. Side by
// side, Abyss Strike's ground (actor 0, spawned last) lay under FxTest's level aura in Ragexe and over it here.
describe('drawing order', () => {
	it('follows the actor ids, not the spawn order', async () => {
		const { default: ClientEffectRenderer } = await import('Renderer/Effects/RagEffect/ClientEffectRenderer.js');
		const { default: RagEffectRenderer } = await import('Renderer/Effects/RagEffect/RagEffectRenderer.js');
		const params = aid => ({
			Init: { ownerAID: aid },
			Inst: { effectID: 1726, startTick: 0, clientPosition: { x: 0, y: 0, z: 0 } }
		});
		const onActor = new ClientEffectRenderer(params(AID));
		const atPoint = new ClientEffectRenderer(params(0));
		const drawn = [];
		for (const renderer of [onActor, atPoint]) {
			renderer.effect.UpdateVisibility = () => drawn.push(renderer.aid);
		}
		const afterRender = vi.spyOn(RagEffectRenderer, 'afterRender').mockImplementation(() => {});
		onActor.render(null, 0);
		atPoint.render(null, 0);
		expect(drawn).toEqual([]);
		ClientEffectRenderer.afterRender(null);
		expect(drawn).toEqual([0, AID]);
		afterRender.mockRestore();
		onActor.free();
		atPoint.free();
	});
});

// CGameActor::GetNameHeight: head-attached screen effects (Dragonic Aura's buff) rise by it; a rider's
// head is higher. Side by side with Ragexe, the buff's dragon circled 5 units too low on a mounted knight.
describe('GetNameHeight', () => {
	const RIDING = 0x20;
	const DRAGON1 = 0x80000;
	const height = entity => {
		const actor = createEffectActor();
		actor.entity = entity;
		return actor.GetNameHeight();
	};

	it('follows the client by job and mount', () => {
		expect(height({ _job: 4252, objecttype: 0, _effectState: DRAGON1 })).toBe(23); // Dragon Knight on a dragon
		expect(height({ _job: 4252, objecttype: 0, _effectState: 0 })).toBe(18); // on foot
		expect(height({ _job: 7, objecttype: 0, _effectState: RIDING })).toBe(23); // Knight on a peco
		expect(height({ _job: 4307, objecttype: 0, _effectState: RIDING })).toBe(19); // Hyper Novice
		expect(height({ _job: 4306, objecttype: 0, _effectState: RIDING })).toBe(18); // Night Watch
		expect(height({ _job: 1002, objecttype: 1, _effectState: RIDING })).toBe(18); // a monster
		expect(height(undefined)).toBe(18);
	});
});
