import { describe, expect, it } from 'vitest';
import RagEffect from 'Renderer/Effects/RagEffect/RagEffect.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import {
	bindEngine,
	newObject,
	syncStatuses,
	g_activeSkillEffects,
	g_cooldownOwner,
	setView,
	cameraYaw,
	cameraPitch,
	cameraView,
	Matrix
} from 'Renderer/Effects/RagEffect/CppRuntime.js';
import glMatrix from 'Utils/gl-matrix.js';
import { clearQueues, pendingTriangles, WHITE_TEXTURE } from 'Renderer/Effects/RagEffect/PrimRenderQueue.js';
import { CooldownState, setCooldownClock } from 'Renderer/Effects/RagEffect/CooldownOwner.js';
import { createEffectActor } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import { CBlurPC, CHalluPC, CHalluNPC } from 'Renderer/Effects/RagEffect/Afterimage.js';
import { bindSpriteLoader, getAction, getSprite, pendingSprites } from 'Renderer/Effects/RagEffect/SpriteResource.js';
import ACT from 'Loaders/Action.js';

// What the converted effects do to actors: tints (CRenderObject::SetColor,
// AM_CHANGE_COLOR) and afterimages (CBlurPC, CHalluPC...), with the client's timing.

const BM_RGB = 0;
const AM_CHANGE_COLOR = 127;
const AM_RETURN_COLOR = 128;

/** ticks an object lives: OnProcess true until it ends */
function lifetime(object, max = 1000) {
	let ticks = 0;
	while (ticks < max && object.OnProcess()) {
		ticks++;
	}
	return ticks;
}

describe('RagEffect actor tints', () => {
	it('starts white and SetColor keeps the channels given -1', () => {
		const actor = createEffectActor();
		expect(actor.render.color >>> 0).toBe(0xffffffff);
		actor.SetColor(-1, 250, 120, -1);
		expect(actor.render.colorChannels).toMatchObject({ alpha: 255, red: 250, green: 120, blue: 255 });
		actor.SetColor(50, -1, -1, -1);
		expect(actor.render.colorChannels.alpha).toBe(50);
	});

	it('AM_CHANGE_COLOR locks the colour and keeps the old one, AM_RETURN_COLOR unlocks', () => {
		const actor = createEffectActor();
		actor.SendMsg(null, AM_CHANGE_COLOR, 250, 120, 120, 0, 0, 0);
		expect(actor.render.color >>> 0).toBe(0xfffa7878);
		expect(actor.render.colorLocked).toBe(1);
		expect(actor.render.savedTintChannels).toMatchObject({ alpha: 255, red: 255, green: 255, blue: 255 });
		expect(actor.render.targetTintChannels).toMatchObject({ alpha: 255, red: 250, green: 120, blue: 120 });

		// locked: ModifyArgb does nothing
		actor.ModifyArgb(8, 8, 8, 8);
		expect(actor.render.color >>> 0).toBe(0xfffa7878);

		actor.SendMsg(null, AM_RETURN_COLOR, 0, 0, 0, 0, 0, 0);
		expect(actor.render.savedTintColor).toBe(0);
		expect(actor.render.colorLocked).toBe(0);
		// the actor's OnProcess steps it back to white
		let ticks = 0;
		while (actor.render.color >>> 0 !== 0xffffffff && ticks < 100) {
			actor.ModifyArgb(8, 8, 8, 8);
			ticks++;
		}
		expect(ticks).toBe(17); // green and blue: 120 -> 255 by 8
	});
});

describe('RagEffect afterimages', () => {
	it('copies its source and fades as CBlurPC does', () => {
		const source = createEffectActor();
		source.render.position.x = 12;
		source.render.curMotion = 3;
		const blur = newObject('CBlurPC', source);
		expect(blur).toBeInstanceOf(CBlurPC);
		expect(blur.source).toBe(source);
		expect(blur.render.position.x).toBe(12);
		expect(blur.render.curMotion).toBe(3);
		// uncoloured: 0xffffffff down 0x10000000 a tick while it is not below that
		expect(lifetime(blur)).toBe(15);

		const coloured = newObject('CBlurPC', source);
		coloured.SendMsg(null, BM_RGB, 250, 200, 200, 0, 0, 0);
		expect(coloured.render.colorChannels).toMatchObject({ alpha: 180, red: 250, green: 200, blue: 200 });
		expect(lifetime(coloured)).toBe(22); // 0xb4fac8c8 down 0x08000000 a tick
	});

	it('keeps a hallucination 105 ticks, launches EF_HALLUTIME at 110, then fades every 4th tick', () => {
		const launched = [];
		bindEngine({
			spawnEffect(owner, effectId) {
				launched.push([owner, effectId]);
				return null;
			}
		});
		const hallu = newObject('CHalluPC', createEffectActor());
		expect(hallu).toBeInstanceOf(CHalluPC);
		const ticks = lifetime(hallu);
		expect(launched).toEqual([[hallu, EF.EF_HALLUTIME]]);
		// 15 fades of 0x10000000, every 4th tick from 108 on
		expect(ticks).toBe(108 + 4 * 14);

		const npc = newObject('CHalluNPC', createEffectActor());
		expect(npc).toBeInstanceOf(CHalluNPC);
		expect(npc.drawn).toBe(false);
	});

	it('hands the afterimages an effect makes to the engine', () => {
		const objects = [];
		bindEngine({ addWorldObject: object => objects.push(object), spawnEffect: () => null });
		const actor = createEffectActor();
		actor.render.state = 1; // moving: standing, sitting and dead actors leave none
		const effect = new RagEffect(actor, EF.EF_MAKEBLUR, { x: 0, y: 0, z: 0 });
		for (let i = 0; i < 40 && effect.tick(); i++) {
			// ticks
		}
		expect(objects.length).toBeGreaterThan(0);
		expect(objects.every(object => object instanceof CBlurPC && object.source === actor)).toBe(true);
	});
});

describe('RagEffect status column', () => {
	it('keeps the statuses and their clocks as the client does', () => {
		const now = Date.now();
		let statuses = [
			{ id: 10, start: now, end: now + 10000, total: 20000 },
			{ id: 11, start: now, end: Infinity, total: 0 }
		];
		bindEngine({ activeStatuses: () => statuses });
		syncStatuses();
		expect(g_activeSkillEffects.map(effect => [effect.id, effect.expiration])).toEqual([
			[10, (now + 10000) >>> 0],
			[11, 999999]
		]);
		const clock = g_cooldownOwner.Find(10);
		expect(clock).toMatchObject({ duration: 20000, elapsed: 10000, reverse: 1 });
		expect(g_cooldownOwner.Find(11)).toBe(null);

		// unchanged: the same clock; gone: no clock
		syncStatuses();
		expect(g_cooldownOwner.Find(10)).toBe(clock);
		statuses = [];
		syncStatuses();
		expect(g_cooldownOwner.Find(10)).toBe(null);
		expect(g_activeSkillEffects.length).toBe(0);
	});

	it('turns the clock: a quarter gone is segment 2, the last minute turns orange', () => {
		setCooldownClock(() => 1000);
		const state = new CooldownState(0, 100, 100, 400000, 1000, 100000, 1);
		state.x = 100;
		state.y = 100;
		g_cooldownOwner.Draw(0, 0, 16, 16, state, 0, 0, 0);
		expect(state.segment).toBe(2);
		expect(state.vertexCount).toBe(9);
		expect(g_cooldownOwner.reverse.length).toBe(1);
		g_cooldownOwner.ClearReverseCommands();

		const ending = new CooldownState(0, 100, 100, 400000, 1000, 350000, 1);
		g_cooldownOwner.Draw(0, 0, 16, 16, ending, 0, 0, 0);
		g_cooldownOwner.ClearReverseCommands();
		expect(ending.finalMinute).toBe(1);
		expect(ending.color >>> 0).toBe(0xaaff6633);
		setCooldownClock(() => Date.now() >>> 0);
	});

	it('draws the player status icons and their clocks (EF_STATUS_STATE)', () => {
		const now = Date.now();
		bindEngine({
			activeStatuses: () => [
				{ id: 10, start: now, end: now + 10000, total: 20000 },
				{ id: 12, start: now, end: Infinity, total: 0 }
			],
			statusIconName: (id, type) => (type === 0 ? `icon${id}.tga` : null)
		});
		syncStatuses();
		clearQueues();
		const effect = new RagEffect(createEffectActor(), EF.EF_STATUS_STATE, { x: 0, y: 0, z: 0 });
		for (let i = 0; i < 3; i++) {
			effect.tick();
		}
		effect.draw();
		const triangles = Object.values(pendingTriangles()).flat();
		const textures = new Set(triangles.map(triangle => triangle.texture));
		expect(textures).toContain('icon10.tga');
		expect(textures).toContain('icon12.tga');
		// the clock over the timed one (untextured)
		expect(textures).toContain(WHITE_TEXTURE);
		clearQueues();
	});
});

describe('RagEffect camera yaw', () => {
	it('reads CameraState::yaw off the view roBrowser draws with', () => {
		const { mat4 } = glMatrix;
		for (const angle of [0, 30, 90, 135, 180, 270]) {
			const modelView = mat4.create();
			mat4.translateZ(modelView, -20);
			mat4.rotateX(modelView, modelView, (220 / 180) * Math.PI);
			mat4.rotateY(modelView, modelView, (angle / 180) * Math.PI);
			setView(modelView, mat4.create(), 800, 600);
			const yaw = cameraYaw();
			// rotateX 220 degrees: looking down 40 degrees (CameraState::pitch -40)
			expect(cameraPitch()).toBeCloseTo(-40, 3);
			// roBrowser turns the other way round
			expect(yaw).toBeCloseTo((360 - angle) % 360, 3);

			// the client's CView::Refresh at that yaw puts the eye behind the view's forward axis
			const orbit = new Matrix();
			orbit.MakeXRotation((cameraPitch() / 180) * Math.PI);
			orbit.AppendYRotation((yaw / 180) * Math.PI);
			const o = orbit.values;
			const eye = { x: -100 * o[6], z: -100 * o[8] };
			const view = cameraView().values;
			const forward = { x: view[2], z: view[8] };
			const cross = eye.x * forward.z - eye.z * forward.x;
			const dot = eye.x * forward.x + eye.z * forward.z;
			expect(Math.abs(cross)).toBeLessThan(1e-3);
			expect(dot).toBeLessThan(0);
		}
	});
});

describe('RagEffect status icon rows', () => {
	it('keeps the client built-in icon table with its rows and TaeKwon icons', async () => {
		const { STATUS_ICON_ROWS } = await import('Renderer/Effects/RagEffect/StatusIconRows.js');
		expect(Object.keys(STATUS_ICON_ROWS).length).toBe(354);
		// EFST_BLESSING (10): white row, the client's CP949 name read as Latin-1, as roBrowser's
		expect(STATUS_ICON_ROWS[10]).toEqual([[4, 'effect\\\xba\xed\xb7\xb9\xbd\xcc.tga']]);
		// EFST_PROPERTYFIRE (90): red row, i_p_FIRE for TaeKwon jobs
		expect(STATUS_ICON_ROWS[90]).toEqual([
			[1, 'effect\\\xc7\xc1\xb7\xb9\xc0\xd3\xb7\xb1\xc3\xc4.tga', 'effect\\i_p_FIRE.tga']
		]);
	});
});

describe('RagEffect structs taken by value', () => {
	it('leaves the caller its vectors when a primitive moves its own copies (RenderTeiRect)', () => {
		bindEngine({ spawnEffect: () => null });
		const effect = new RagEffect(createEffectActor(), EF.EF_WARPZONE2, { x: 0, y: 0, z: 0 });
		for (let i = 0; i < 3; i++) {
			effect.tick();
		}
		const ring = [...effect.state.primList].find(prim => prim.state.slots[0].life === 1);
		ring.render.position = { x: 100, y: -5, z: 200 };
		const corners = [0, 1, 2, 3].map(i => ({ x: i, y: -i, z: 2 * i }));
		const before = corners.map(corner => ({ ...corner }));
		ring.RenderTeiRect$10({ v: 0 }, 0, 70, 70, ...corners, new Matrix(), 0);
		expect(corners).toEqual(before);
		clearQueues();
	});
});

describe('RagEffect sprite cells', () => {
	it('places a cell by its image corner as CActRes::Load does, from the ACT roBrowser hands over', async () => {
		const layer = { pos: [0, 0], index: 0, is_mirror: 0, scale: [1, 1], color: [1, 1, 1, 1], angle: 0, spr_type: 1 };
		// what the worker hands back: ACT.compile()
		const act = Object.assign(Object.create(ACT.prototype), {
			version: 2.1,
			actions: [{ delay: 4, animations: [{ layers: [layer] }] }],
			sounds: []
		}).compile();
		const spr = { frames: [{ type: 1, width: 64, height: 64 }], rgba_index: 0 };
		bindSpriteLoader(
			(path, onload) => onload(path.endsWith('.act') ? act : spr),
			() => null,
			() => null
		);
		getSprite('cell.spr');
		getAction('cell.act', 'cell.spr');
		await Promise.all(pendingSprites());
		getSprite('cell.spr');
		const cell = getAction('cell.act', 'cell.spr').Frame(0, 0).Cell(0);
		expect([cell.x, cell.y]).toEqual([-32, -32]);
	});
});

describe('RagEffect sprite images', () => {
	it("decodes the file manager's compiled SPR frames as the client's CSprRes::Load", async () => {
		const { default: SPR } = await import('Loaders/Sprite.js');
		const { compiledFrameImage } = await import('Renderer/Effects/RagEffect/SpriteResource.js');
		// a 3x2 colour frame: the file holds A, B, G, R per pixel, bottom row first
		const rows = [
			[
				[255, 10, 20, 30],
				[128, 40, 50, 60],
				[0, 0, 0, 0]
			], // bottom
			[
				[7, 155, 255, 255],
				[255, 1, 2, 3],
				[255, 4, 5, 6]
			] // top
		];
		const rgba = new Uint8Array(rows.flat(2));
		// a 2x1 palette frame: entry 0 is clear, entry 1 red
		const palette = new Uint8Array(1024);
		palette.set([255, 0, 0, 0], 4);
		const spr = Object.assign(Object.create(SPR.prototype), {
			frames: [
				{ type: 0, width: 2, height: 1, data: new Uint8Array([1, 0]) },
				{ type: 1, width: 3, height: 2, data: rgba }
			],
			palette,
			rgba_index: 1,
			_indexed_count: 1
		});
		const compiled = spr.compile();

		const colour = compiledFrameImage(compiled, 1);
		expect([colour.width, colour.height]).toEqual([3, 2]);
		// R, G, B, A, top row first
		expect(Array.from(colour.pixels)).toEqual([
			255, 255, 155, 7, 3, 2, 1, 255, 6, 5, 4, 255,
			30, 20, 10, 255, 60, 50, 40, 128, 0, 0, 0, 0
		]);
		const indexed = compiledFrameImage(compiled, 0);
		expect(Array.from(indexed.pixels)).toEqual([255, 0, 0, 255, 0, 0, 0, 0]);
	});
});

describe('RagEffect facing the camera', () => {
	it("turns the level 99 aura's motes by the camera's yaw and pitch (FaceCamera)", () => {
		const { mat4 } = glMatrix;
		const modelView = mat4.create();
		mat4.translateZ(modelView, -20);
		mat4.rotateX(modelView, modelView, (220 / 180) * Math.PI);
		mat4.rotateY(modelView, modelView, (30 / 180) * Math.PI);
		setView(modelView, mat4.create(), 800, 600);
		bindEngine({ spawnEffect: () => null });
		const effect = new RagEffect(createEffectActor(), EF.EF_LEVEL99_3, { x: 0, y: 0, z: 0 });
		for (let i = 0; i < 3; i++) {
			effect.tick();
		}
		const motes = [...effect.state.primList][0];
		// yaw 330: 360 - 330; pitch -40: 360 + 40 + 90 - 360 (the int16 casts truncate: within a degree)
		expect(Math.abs(motes.state.slots[0].alphaT - 30)).toBeLessThanOrEqual(1);
		expect(Math.abs(motes.state.slots[1].alphaT - 130)).toBeLessThanOrEqual(1);
	});
});

describe('RagEffect struct arrays', () => {
	it('keeps copies in an array built from vectors, so the aura motes stay small squares (RenderGroundFog)', () => {
		bindEngine({ spawnEffect: () => null });
		const effect = new RagEffect(createEffectActor(), EF.EF_LEVEL99_3, { x: 0, y: 0, z: 0 });
		const motes = [...effect.state.primList][0] || null;
		let spread = 0;
		let quads = 0;
		for (let i = 0; i < 120; i++) {
			effect.tick();
			const prim = motes || [...effect.state.primList][0];
			const draw = prim['RenderTeiRect$18'];
			prim['RenderTeiRect$18'] = function (count, alpha, ...corners) {
				const points = corners.slice(0, 4);
				for (const a of points) {
					for (const b of points) {
						spread = Math.max(spread, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
					}
				}
				quads++;
				return draw.call(this, count, alpha, ...corners);
			};
			effect.draw();
			delete prim['RenderTeiRect$18'];
		}
		clearQueues();
		expect(quads).toBeGreaterThan(0);
		// a square 0.8 from its centre to each corner: 1.6 across
		expect(spread).toBeLessThan(1.7);
	});
});

describe('RagEffect scalar references', () => {
	it("writes through a float& into the primitive: the level 99 aura's ground light is 15 out (TexturedDoubleRing)", () => {
		bindEngine({ spawnEffect: () => null });
		const effect = new RagEffect(createEffectActor(), EF.EF_LEVEL99_2, { x: 0, y: 0, z: 0 });
		effect.tick();
		const ground = [...effect.state.primList][0];
		expect(ground.state.slots[0].distance).toBe(15);
		expect(ground.state.slots[1].distance).toBe(15);
	});
});
