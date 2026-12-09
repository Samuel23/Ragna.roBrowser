/**
 * @module Renderer/Effects/RagEffect/EffectPrimitive
 *
 * The official client's CEffectPrim (rodecomp Contents/Effects/Primitives):
 * one moving, drawn part of an effect, launched and configured by its master
 * CRagEffect (RagEffect.js).
 *
 * Its code is converted from the client by roBrowser-rodecomp/tools/cpp2js
 * (gen/EffectPrim.gen.js): every member function keeps its C++ name and is
 * installed on this class. The camelCase methods are the entry points the
 * engine calls.
 */

import { EffectPrimMethods } from './gen/EffectPrim.gen.js';
import { RenderObjectMethods } from './gen/RenderObject.gen.js';
import { makeStruct, cameraView, RenderObjectDefaults } from './CppRuntime.js';

export default class EffectPrimitive {
	constructor() {
		/** @var {object} EffectPrimitiveState */
		this.state = makeStruct('EffectPrimitiveState');
		/** @var {object} RenderObjectState (CRenderObject) */
		this.render = makeStruct('RenderObjectState');
		this.Construct();
	}

	/**
	 * CEffectPrim::Initialize
	 *
	 * @param {RagEffect} master
	 * @param {number} type PP_*
	 * @param {object} deltaPos vec3
	 */
	initialize(master, type, deltaPos) {
		this.Initialize(master, type, deltaPos);
	}

	/**
	 * CEffectPrim::OnProcess: one tick of the client's 60 a second
	 *
	 * @return {boolean} false once the primitive is over
	 */
	onProcess() {
		return !!this.OnProcess();
	}

	/**
	 * CEffectPrim::Render: submit this tick's triangles, projected with the
	 * camera's view (CppRuntime setView)
	 */
	draw() {
		this.Render(cameraView());
	}
}

// CEffectPrim : CRenderObject
Object.assign(EffectPrimitive.prototype, RenderObjectDefaults, RenderObjectMethods, EffectPrimMethods);

/**
 * The client's 0xAARRGGBB diffuse, from a float alpha and int channels
 * (the end of CEffectPrim::ProcessAlpha)
 *
 * @return {number}
 */
export function makeArgb(alpha, red, green, blue) {
	const a = alpha < 0 ? Math.ceil(alpha) : Math.floor(alpha);
	return ((((a * 256 + (red & 0xff)) * 256 + (green & 0xff)) * 256 + (blue & 0xff)) >>> 0) >>> 0;
}
