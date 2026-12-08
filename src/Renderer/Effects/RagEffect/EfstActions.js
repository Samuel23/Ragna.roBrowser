/**
 * @module Renderer/Effects/RagEffect/EfstActions
 *
 * CSkillActionMgr's status side (SkillInfo.cpp): OnEfstBegin, OnEfstEnd and OnEfstUpdate build the status's
 * CEfstAction (EfstActionRegistrar, gen/EfstActionHandlers.gen.js converted by cpp2js) and call it. The client
 * reaches them from AM_STATUS_CHANGE's default case (GameObject.cpp) for a status with no case of its own, and
 * from CPlayer::ReapplySkillEffects; HasEfstAction decides which statuses the packet handlers send on to the
 * player (PlayerStatusChangeSent). Shadow Exceed's trail (EF_KAGEMUSYA) ends in CEfstAction_SHADOW_EXCEED::OnEfstEnd.
 */

import * as rt from './CppRuntime.js';
import { EfstActionMethods, EFST_ACTION_BASES, EFST_ACTION_REGISTRY } from './gen/EfstActionHandlers.gen.js';

/** the methods of a CEfstAction class with its bases', as C++ resolves a virtual call (SkillActions.js classMethods) */
const _classMethods = new Map();
function classMethods(cls) {
	let methods = _classMethods.get(cls);
	if (!methods) {
		const bases = EFST_ACTION_BASES[cls] || [];
		methods = Object.assign(
			{},
			...bases.slice(1).reverse().map(classMethods),
			bases.length ? classMethods(bases[0]) : {},
			EfstActionMethods[cls] || {}
		);
		_classMethods.set(cls, methods);
	}
	return methods;
}

/**
 * @param {number} efstId EFST_* id
 * @return {boolean} CSkillActionMgr::HasEfstAction: a CEfstAction is registered for the status
 */
export function hasEfstAction(efstId) {
	return Object.prototype.hasOwnProperty.call(EFST_ACTION_REGISTRY, efstId);
}

const _failed = new Set();

/** CreateEfstAction, then action->method(...args): a new action each call (std::unique_ptr), none keeps state */
function run(efstId, method, args) {
	if (!hasEfstAction(efstId)) {
		return false;
	}
	const cls = EFST_ACTION_REGISTRY[efstId];
	const action = Object.create(classMethods(cls));
	if (typeof action[method] === 'function') {
		try {
			action[method](...args);
		} catch (error) {
			// a client member the runtime lacks: reported once
			const key = cls + ':' + method;
			if (!_failed.has(key)) {
				_failed.add(key);
				console.warn(`[EfstActions] ${cls}::${method}`, error);
			}
		}
	}
	return true;
}

/**
 * CSkillActionMgr: the converted code reaches it as g_skillActionMgr and CSkillActionMgr::GetInstance() (registered by
 * SkillDamage.js, the same object); its skill side is SkillActions.js's
 */
Object.assign(rt.g_skillActionMgr, {
	OnEfstBegin(efstId, value1, value2, value3, actor, flag) {
		return run(efstId, 'OnEfstBegin', [efstId, value1, value2, value3, actor, flag]);
	},
	OnEfstEnd(efstId, value1, value2, value3, actor) {
		return run(efstId, 'OnEfstEnd', [efstId, value1, value2, value3, actor]);
	},
	OnEfstUpdate(efstId, value, value2, value3, actor) {
		return run(efstId, 'OnEfstUpdate', [efstId, value, value2, value3, actor]);
	},
	HasEfstAction: hasEfstAction
});
