/**
 * What the effect capture replays share (RagEffectCapture, ClientEffectCapture): game files from the
 * remote client, and the comparison of a submitted triangle or command with the game's.
 */

const REMOTE = process.env.RAGEFFECT_REMOTE || 'http://127.0.0.1/remotephp/';

/** a game file, as roBrowser's FileManager asks the remote client for it */
export async function fetchFile(file) {
	const url = REMOTE + file.replace(/\\/g, '/').replace(/[^/]+/g, part => encodeURIComponent(part));
	// the local server drops a request now and then under a full run: a miss is cached for the run, so retry
	let failure = null;
	for (let attempt = 0; attempt < 4; attempt++) {
		try {
			const response = await fetch(url);
			if (response.ok) {
				return await response.arrayBuffer();
			}
			failure = new Error(`${response.status} ${file}`);
			if (response.status === 404) {
				break;
			}
		} catch (error) {
			failure = error;
		}
	}
	console.error('[capture] cannot fetch', file, String(failure));
	throw failure;
}

export function textureKey(name) {
	return String(name || '')
		.toLowerCase()
		.replace(/\\/g, '/')
		.replace(/^data\/texture\//, '');
}

export const TOLERANCE = { xy: 0.02, z: 2e-5, rhw: 1e-6, uv: 1e-4 };

/** how a JS triangle differs from the game's, or null */
export function compareTriangle(game, triangle, flags) {
	const problems = [];
	if (!!game.cmd !== !!triangle.cmd || game.v.length !== triangle.vertices.length) {
		return `${triangle.cmd ? 'command' : 'triangle'} of ${triangle.vertices.length} != ${game.cmd ? 'command' : 'triangle'} of ${game.v.length}`;
	}
	const name = triangle.texture ? textureKey(triangle.texture.name) : '';
	// the game draws sprites from its atlas (an unnamed texture, uv a part of it); the port from a
	// texture of the frame (uv 0 to 1): the same image, so each corner must take the same edge of it
	const atlas = game.name === '' && /\.spr#\d+$/.test(name);
	const padded = game.cmd ? paddingScale(game, triangle) : null;
	if (!atlas && name !== textureKey(game.name)) {
		problems.push(`texture ${name} != ${game.name}`);
	}
	if (flags !== game.f) {
		problems.push(`flags ${flags} != ${game.f}`);
	}
	// a triangle's own blend is read only with RSF_CUSTOM_BLEND (the game leaves it unset otherwise)
	if ((flags & 4) && ((triangle.sourceBlend >>> 0) !== game.sb || (triangle.destinationBlend >>> 0) !== game.db)) {
		problems.push(`blend ${triangle.sourceBlend}/${triangle.destinationBlend} != ${game.sb}/${game.db}`);
	}
	for (let i = 0; i < game.v.length; i++) {
		const v = triangle.vertices[i];
		const [x, y, z, rhw, diffuse, specular, u, w] = game.v[i];
		const off = [];
		// far off screen (a vertex by the camera plane) a float32 step is more than the tolerance: 2 ulps
		const near = (a, b) =>
			b === null ? Number.isNaN(a) : a === b || Math.abs(a - b) <= Math.max(TOLERANCE.xy, Math.abs(b) * 2 ** -22);
		if (!near(v.x, x) || !near(v.y, y)) {
			off.push(`xy ${v.x.toFixed(3)},${v.y.toFixed(3)} (uv ${+v.u.toFixed(3)},${+v.v.toFixed(3)}) != ${x},${y} (uv ${u},${w})`);
		}
		if (!(z === null ? Number.isNaN(v.z) : v.z === z || Math.abs(v.z - z) <= TOLERANCE.z)) {
			off.push(`z ${v.z} != ${z}`);
		}
		const rhwOk =
			rhw === null
				? Number.isNaN(v.rhw)
				: v.rhw === rhw || Math.abs(v.rhw - rhw) <= Math.max(TOLERANCE.rhw, Math.abs(rhw) * 1e-5);
		if (!rhwOk) {
			off.push(`rhw ${v.rhw} != ${rhw}`);
		}
		if (!sameColor(v.diffuse, diffuse)) {
			off.push(`diffuse ${hex(v.diffuse)} != ${hex(diffuse)}`);
		}
		if ((v.specular >>> 0) !== specular) {
			off.push(`specular ${hex(v.specular)} != ${hex(specular)}`);
		}
		if (atlas) {
			const us = game.v.map(g => g[6]);
			const vs = game.v.map(g => g[7]);
			const edge = (value, values) => (value === Math.min(...values) ? 0 : 1);
			const ours = triangle.vertices.slice(0, game.v.length);
			if (edge(u, us) !== edge(v.u, ours.map(o => o.u)) || edge(w, vs) !== edge(v.v, ours.map(o => o.v))) {
				off.push(`uv corner ${v.u},${v.v} != ${u},${w} of the atlas`);
			}
		} else if (game.cmd && padded) {
			// a .str command: the game's texture is padded to a power of two (uv up to image / texture),
			// the port's is the image (uv up to 1): the same image, uv scaled by one factor an axis
			if (Math.abs(v.u - u * padded.u) > TOLERANCE.uv || Math.abs(v.v - w * padded.v) > TOLERANCE.uv) {
				off.push(`uv ${v.u},${v.v} != ${u},${w} scaled ${padded.u},${padded.v}`);
			}
		} else if (Math.abs(v.u - u) > TOLERANCE.uv || Math.abs(v.v - w) > TOLERANCE.uv) {
			off.push(`uv ${v.u},${v.v} != ${u},${w}`);
		}
		if (off.length) {
			problems.push(`v${i}: ${off.join('; ')}`);
		}
	}
	return problems.length ? problems.join(' | ') : null;
}

/**
 * For a command: the scale from the game's uv to the port's, an axis (1 when they agree), or null
 * when it is no power-of-two padding (a factor below 1, or none that fits)
 */
function paddingScale(game, triangle) {
	const factor = (gameValues, portValues) => {
		const top = Math.max(...gameValues);
		const ours = Math.max(...portValues);
		if (top <= 0 || ours <= 0) {
			return 1;
		}
		const k = ours / top;
		return k >= 1 - 1e-6 && k <= 64 ? k : null;
	};
	const vertices = triangle.vertices.slice(0, game.v.length);
	const u = factor(game.v.map(v => v[6]), vertices.map(v => v.u));
	const v = factor(game.v.map(g => g[7]), vertices.map(o => o.v));
	return u && v ? { u, v } : null;
}

/** colours within one step a channel (float to byte roundings) */
function sameColor(a, b) {
	for (let shift = 0; shift < 32; shift += 8) {
		if (Math.abs(((a >>> shift) & 0xff) - ((b >>> shift) & 0xff)) > 1) {
			return false;
		}
	}
	return true;
}

function hex(value) {
	return '0x' + (value >>> 0).toString(16).padStart(8, '0');
}
