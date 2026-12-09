import { describe, expect, it } from 'vitest';
import glMatrix from 'Utils/gl-matrix.js';
const { mat4 } = glMatrix;
import { g_modeMgr, setView } from 'Renderer/Effects/RagEffect/CppRuntime.js';
import { MatrixMult, TransformToView } from 'Renderer/Effects/RagEffect/gen/EZ2STRScreenEffect.gen.js';

// camera.frame.inverse (CEZ2STRScreenEffect::ApplyHeadOffset): back from camera space to the world

describe('camera.frame.inverse', () => {
	it('undoes the view', () => {
		const modelView = mat4.create();
		mat4.translate(modelView, modelView, [3, -7, -60]);
		mat4.rotateX(modelView, modelView, 0.7);
		mat4.rotateY(modelView, modelView, -1.1);
		mat4.translate(modelView, modelView, [-150, 2, -230]);
		setView(modelView, mat4.create(), 1024, 768);
		const frame = g_modeMgr.GetGameMode().camera.frame;
		const point = { x: 777.5, y: -41.25, z: 1172.5 };
		const inView = { x: 0, y: 0, z: 0 };
		TransformToView(inView, point, frame.view.values);
		const back = { x: 0, y: 0, z: 0 };
		MatrixMult(back, inView, frame.inverse.values);
		expect(back.x).toBeCloseTo(point.x, 2);
		expect(back.y).toBeCloseTo(point.y, 2);
		expect(back.z).toBeCloseTo(point.z, 2);
	});
});
