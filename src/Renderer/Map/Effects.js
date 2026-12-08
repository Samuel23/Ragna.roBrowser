/**
 * Renderer/Map/Effects.js
 *
 * Display 3D effects
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 *
 * @author Vincent Thibault
 *
 * A map's effects whose id plays the client's converted code (EffectTable
 * type RAG or CEFFECT) run as the client runs them (CWorld::LoadMapEffects):
 * an id of the CEffect family is spawned once and stays (its CheckRange shows
 * it near the player), any other is relaunched by a CEffectMaker every `delay`
 * ticks while the player is within 130 units, with the record's parameters.
 * The emitters, magic floors and evil's paws are then set up by the map's
 * EffectTool script (EffectLists::LoadMapEffectScript, EffectTool.js).
 * Other ids keep roBrowser's persistent effect.
 */

import glMatrix from 'Utils/gl-matrix.js';
import EffectManager from 'Renderer/EffectManager.js';
import EffectDB from 'DB/Effects/EffectTable.js';
import RagEffectRenderer, { RAG_TICK_MS, toClientUnits } from 'Renderer/Effects/RagEffect/RagEffectRenderer.js';
import ClientEffectRenderer from 'Renderer/Effects/RagEffect/ClientEffectRenderer.js';
import { bindRagEffects } from 'Renderer/Effects/RagEffect/RagEffectEngine.js';
import { rand } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { EF } from 'Renderer/Effects/RagEffect/RagEffectData.js';
import { effectLists, INDEXED_IDS } from 'Renderer/Effects/RagEffect/ClientEffect.js';
import { createEffectToolScript, mapScriptName } from 'Renderer/Effects/RagEffect/EffectTool.js';
import Client from 'Core/Client.js';
import MapRenderer from 'Renderer/MapRenderer.js';

/**
 * Sound renderer namespace
 */
const vec3 = glMatrix.vec3;
const _list = [];
/** the map's centre in roBrowser's client units (setOrigin) */
const _origin = { x: 0, z: 0 };

/** CEffectMaker::OnProcess: within this distance (client units, x and z) of the player */
const MAKER_RANGE = 130;
/** ticks caught up at most after a stall (hidden tab) */
const MAX_CATCH_UP = 30;

/** the effect table's way of playing an id: 'RAG', 'CEFFECT' or roBrowser's own */
function clientKind(id) {
	const entry = EffectDB[id];
	const type = entry && entry[0] && entry[0].type;
	return type === 'RAG' || type === 'CEFFECT' ? type : null;
}

/**
 * The record's point in the client's units. MapRenderer moved the effect a
 * cell up (its "+ 1"): the client places it at the record's height.
 */
function recordPosition(mapEffect) {
	const point = toClientUnits(mapEffect.pos);
	point.y = Math.fround(point.y + 5);
	return point;
}

/** CEffectMaker's RandomBelow */
function randomBelow(range) {
	return range === 0 ? 0 : Math.max(rand() % range, 0);
}

/** static_cast<unsigned>(float), as the client's x86 build converts (through a 64-bit int) */
function toUnsigned(value) {
	return Number(BigInt.asUintN(32, BigInt(Math.trunc(value))));
}

/**
 * CEffectMaker::SendMsg(AM_SETPOS): the record's id, interval and parameters
 *
 * @param {object} mapEffect RSW effect record (Loaders/World.js: delay is the file's times 10)
 */
function makeMaker(mapEffect) {
	const delay = Math.fround(mapEffect.delay / 10);
	const maker = {
		position: recordPosition(mapEffect),
		param: mapEffect.param.map(Math.fround),
		spawnInterval: 0,
		elapsedFrames: 0,
		ticks: 0,
		startTick: -1
	};
	if (mapEffect.id !== EF.EF_FIREFLY) {
		maker.spawnInterval = toUnsigned(delay);
		maker.elapsedFrames = toUnsigned(Math.fround(delay - randomBelow(24)));
	} else {
		const jitter = randomBelow(Math.trunc(Math.fround(delay / 10)));
		maker.spawnInterval = toUnsigned(Math.fround(Math.fround(jitter + delay) - Math.fround(delay / 20)));
		maker.elapsedFrames = randomBelow(Math.trunc(Math.fround(delay + 1)));
	}
	return maker;
}

/**
 * Add 3D sound to the list
 */
function add(mapEffect) {
	_list.push(mapEffect);
	mapEffect.kind = clientKind(mapEffect.id);
	if (mapEffect.kind === 'RAG') {
		mapEffect.maker = makeMaker(mapEffect);
	}
}

/** the Lua the EffectTool scripts run in (the client's hotkey script): made once */
let _effectTool = null;
function effectTool() {
	if (!_effectTool) {
		_effectTool = createEffectToolScript(
			async () => {
				const wasmUrl = (await import('Vendors/liblua5.1.wasm?url')).default;
				const CLua = (await import('Vendors/wasmoon-lua5.1.js')).default;
				return CLua.Lua.create({ customWasmUri: wasmUrl });
			},
			file =>
				new Promise(resolve => {
					Client.loadFile(file, resolve, () => resolve(null));
				})
		);
	}
	return _effectTool;
}

/** the current map's EffectTool script: { name, ready, script } */
let _mapScript = null;

/**
 * Whether the map's EffectTool script can run. The client has it at once and configures its emitters
 * as soon as they are spawned: here they wait for it, so that they never show the class's defaults.
 */
function mapScriptReady() {
	const name = mapScriptName(String(MapRenderer.currentMap || ''));
	if (!_mapScript || _mapScript.name !== name) {
		const state = { name, ready: false, script: null };
		_mapScript = state;
		effectTool()
			.then(script => script.load(name).then(() => script))
			.then(
				script => {
					state.script = script;
					state.ready = true;
				},
				error => {
					console.error('[Effects] no EffectTool script for', name, error);
					state.ready = true;
				}
			);
	}
	return _mapScript.ready;
}

/** a map record's CEffect, while EffectManager keeps it */
function liveEffect(mapEffect) {
	return mapEffect.renderer && mapEffect.renderer.effect;
}

/**
 * CWorld::LoadMapEffects's EffectLists::Spawn of the records whose ids have an allocator, then
 * EffectLists::LoadMapEffectScript: the map's EffectTool script sets up its emitters by index.
 */
function spawnClientEffects() {
	const missing = _list.filter(mapEffect => mapEffect.kind === 'CEFFECT' && !liveEffect(mapEffect));
	if (!missing.length) {
		return;
	}
	const configured = missing.some(mapEffect => INDEXED_IDS.has(mapEffect.id));
	if (configured && !mapScriptReady()) {
		missing.filter(mapEffect => !INDEXED_IDS.has(mapEffect.id)).forEach(spawnMapEffect);
		return;
	}
	missing.forEach(spawnMapEffect);
	if (configured) {
		// the records in the RSW's order, as the script numbers them
		effectLists.ClearIndexed();
		for (const mapEffect of _list) {
			const effect = liveEffect(mapEffect);
			if (effect) {
				effectLists.Index(effect);
			}
		}
		if (_mapScript.script) {
			_mapScript.script.run(_mapScript.name, _origin);
		}
	}
}

/**
 * EffectLists::Spawn(0, id, position): on no actor, for as long as the map is up. Spawned from spam,
 * and again when EffectManager dropped it (a teleport on the same map frees every effect).
 */
function spawnMapEffect(mapEffect) {
	if (liveEffect(mapEffect)) {
		return;
	}
	bindRagEffects(EffectManager);
	const Params = {
		effect: { type: 'CEFFECT' },
		Inst: {
			effectID: mapEffect.id,
			// no position: EffectManager's 20 cell culling is not the client's, its own range check is
			position: null,
			clientPosition: recordPosition(mapEffect),
			startTick: 0
		},
		Init: { ownerAID: 0, position: mapEffect.pos }
	};
	mapEffect.renderer = new ClientEffectRenderer(Params);
	EffectManager.add(mapEffect.renderer, Params);
}

/**
 * Remove data from memory
 */
function free() {
	_list.length = 0;
	_mapScript = null;
	effectLists.ClearIndexed();
}

/**
 * Get effect from list
 */
function get(GID) {
	return _list.find(mapEffect => mapEffect.name == GID) || null;
}

/**
 * Remove effect from list
 */
function remove(GID) {
	const index = _list.findIndex(mapEffect => mapEffect.name == GID);
	if (index !== -1) {
		_list.splice(index, 1);
	}
}

/**
 * CEffectMaker::OnProcess, a tick: launches the effect (with the record's
 * parameters) when the player is near and the interval is up
 */
function processMaker(mapEffect, player, tick) {
	const maker = mapEffect.maker;
	const f = Math.fround;
	const dx = f(maker.position.x - player.x);
	const dz = f(maker.position.z - player.z);
	const distance = f(Math.sqrt(f(f(dx * dx) + f(dz * dz))));
	if (distance < MAKER_RANGE && maker.elapsedFrames >= maker.spawnInterval) {
		maker.elapsedFrames = 0;
		bindRagEffects(EffectManager);
		const Params = {
			effect: { type: 'RAG' },
			Inst: {
				effectID: mapEffect.id,
				// no position: EffectManager's 20 cell culling is not the client's, its own range check is
				position: null,
				clientPosition: maker.position,
				param: maker.param,
				startTick: tick
			},
			Init: { ownerAID: mapEffect.name, position: mapEffect.pos }
		};
		EffectManager.add(new RagEffectRenderer(Params), Params);
	}
	maker.elapsedFrames = (maker.elapsedFrames + 1) >>> 0;
}

/**
 * Add effects to scene
 *
 * @param {vec3} position
 */
function spam(position, tick) {
	const player = toClientUnits(position);
	spawnClientEffects();
	_list.forEach(mapEffect => {
		if (mapEffect.kind === 'RAG') {
			// the world's objects run on the game's 60 Hz ticks
			const maker = mapEffect.maker;
			if (maker.startTick < 0) {
				maker.startTick = tick;
			}
			const due = Math.floor((tick - maker.startTick) / RAG_TICK_MS) + 1;
			if (due - maker.ticks > MAX_CATCH_UP) {
				maker.ticks = due - MAX_CATCH_UP;
			}
			while (maker.ticks < due) {
				maker.ticks++;
				processMaker(mapEffect, player, tick);
			}
			return;
		}
		if (mapEffect.kind === 'CEFFECT') {
			return;
		}

		// distance need to be less than 25 cells (seems like it's
		// how the official client handle it).
		if (!mapEffect.isVisible && vec3.dist(mapEffect.pos, position) < 25) {
			const EF_Init_Par = {
				effectId: mapEffect.id,
				ownerAID: mapEffect.name,
				position: mapEffect.pos,
				startTick: tick,
				persistent: true
			};

			EffectManager.spam(EF_Init_Par);
			mapEffect.isVisible = true;
		} else if (mapEffect.isVisible && vec3.dist(mapEffect.pos, position) >= 25) {
			EffectManager.remove(null, mapEffect.name);
			mapEffect.isVisible = false;
		}
	});
}

/**
 * Export
 */
/**
 * The map's centre, where the client's map points start (the RSW's 0, 0), in roBrowser's client units
 *
 * @param {number} width GND width in tiles
 * @param {number} height GND height in tiles
 */
function setOrigin(width, height) {
	_origin.x = width * 5;
	_origin.z = height * 5;
}

export default {
	add: add,
	setOrigin: setOrigin,
	free: free,
	get: get,
	remove: remove,
	spam: spam
};
