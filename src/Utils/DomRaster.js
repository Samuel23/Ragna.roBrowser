/**
 * Utils/DomRaster.js
 *
 * Draws the page's visible DOM (the interface windows, the cursor) onto a 2D canvas, as the client's back buffer has
 * them when CMode::TakeScreenshot saves it: g_windowMgr.DrawWindows and DrawCursor come before Present.
 *
 * The visible elements are copied with their computed styles (shadow roots flattened, ::before / ::after made
 * spans, canvases made images, scrolled boxes offset) into an SVG foreignObject, with every image and the
 * page's @font-face fonts as data URLs, and the SVG is drawn as an image.
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 */

const XHTML = 'http://www.w3.org/1999/xhtml';

/** @var {Map<string, Promise<string|null>>} url -> data URL, kept across screenshots (blob URLs are immutable) */
const _dataUrls = new Map();

/** @var {Map<string, CSSStyleDeclaration>} tag -> a fresh element's computed style (an unstyled frame) */
const _defaults = new Map();
let _sandbox = null;

/**
 * @param {string} url
 * @return {Promise<string|null>} the resource as a data URL, null when it cannot be read
 */
function toDataUrl(url) {
	if (url.startsWith('data:')) {
		return Promise.resolve(url);
	}
	if (!_dataUrls.has(url)) {
		_dataUrls.set(
			url,
			fetch(url)
				.then(response => (response.ok ? response.blob() : null))
				.then(
					blob =>
						blob &&
						new Promise(resolve => {
							const reader = new FileReader();
							reader.onload = () => resolve(reader.result);
							reader.onerror = () => resolve(null);
							reader.readAsDataURL(blob);
						})
				)
				.catch(() => null)
		);
	}
	return _dataUrls.get(url);
}

/**
 * @param {HTMLImageElement} img
 * @return {string|null} a data URL of its pixels when it is loaded (cached by its source), else its source to read,
 * null when it draws nothing
 */
function imageDataUrl(img) {
	const src = img.currentSrc || img.src;
	if (!src) {
		return null;
	}
	if (src.startsWith('data:')) {
		return src;
	}
	if (!img.complete || !img.naturalWidth) {
		return src;
	}
	if (!_dataUrls.has(src)) {
		try {
			const canvas = document.createElement('canvas');
			canvas.width = img.naturalWidth;
			canvas.height = img.naturalHeight;
			canvas.getContext('2d').drawImage(img, 0, 0);
			_dataUrls.set(src, Promise.resolve(canvas.toDataURL()));
		} catch {
			return src; // another origin's image: fetched, if it allows it
		}
	}
	return src;
}

/**
 * @param {string} tag
 * @return {CSSStyleDeclaration} what an element of this tag computes to with no author style
 */
function defaultStyle(tag) {
	if (!_defaults.has(tag)) {
		if (!_sandbox) {
			_sandbox = document.createElement('iframe');
			_sandbox.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
			document.body.appendChild(_sandbox);
		}
		const element = _sandbox.contentDocument.createElement(tag);
		_sandbox.contentDocument.body.appendChild(element);
		_defaults.set(tag, _sandbox.contentWindow.getComputedStyle(element));
	}
	return _defaults.get(tag);
}

/**
 * The copy of one page: its elements, the urls it draws and their CSS variables
 */
class Snapshot {
	constructor() {
		this.urls = new Map(); // url -> css variable index
	}

	/**
	 * url(...) in a style value made var(--uN), filled with the data URL once read
	 *
	 * @param {string} value
	 * @return {string}
	 */
	urlVars(value) {
		return value.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/g, (match, quote, url) => {
			if (!this.urls.has(url)) {
				this.urls.set(url, this.urls.size);
			}
			return `var(--u${this.urls.get(url)})`;
		});
	}

	/**
	 * Inline the computed style of an element (or one of its pseudo-elements) on its copy: every property, except
	 * those both its tag's default and its parent's value give it already
	 *
	 * @param {Element} copy
	 * @param {CSSStyleDeclaration} style
	 * @param {CSSStyleDeclaration|null} parent the original parent's computed style
	 * @param {string} tag
	 */
	inline(copy, style, parent, tag) {
		const base = defaultStyle(tag);
		const out = [];
		for (let i = 0, count = style.length; i < count; ++i) {
			const name = style[i];
			let value = style.getPropertyValue(name);
			if (
				name.startsWith('--') ||
				(value === base.getPropertyValue(name) && (!parent || value === parent.getPropertyValue(name)))
			) {
				continue;
			}
			if (value.includes('url(')) {
				value = this.urlVars(value);
			}
			out.push(`${name}:${value}`);
		}
		// transitions and animations would start over in the copy
		out.push('transition:none', 'animation:none');
		copy.setAttribute('style', out.join(';'));
	}

	/**
	 * @param {Element} element
	 * @param {string} which ::before or ::after
	 * @param {CSSStyleDeclaration} parent the element's computed style
	 * @return {Element|null} the pseudo-element as a span
	 */
	pseudo(element, which, parent) {
		const style = getComputedStyle(element, which);
		const content = style.getPropertyValue('content');
		if (!content || content === 'none' || content === 'normal' || style.getPropertyValue('display') === 'none') {
			return null;
		}
		const span = document.createElementNS(XHTML, 'span');
		this.inline(span, style, parent, 'span');
		const text = /^(['"])(.*)\1$/.exec(content);
		if (text) {
			span.textContent = text[2].replace(/\\([0-9a-f]{1,6}) ?/gi, (m, hex) =>
				String.fromCodePoint(parseInt(hex, 16))
			);
		}
		return span;
	}

	/**
	 * @param {Node} node
	 * @param {CSSStyleDeclaration|null} parent the original parent's computed style
	 * @return {Node|null} its copy, null when nothing of it shows
	 */
	copy(node, parent) {
		if (node.nodeType === Node.TEXT_NODE) {
			return document.createTextNode(node.nodeValue);
		}
		if (node.nodeType !== Node.ELEMENT_NODE) {
			return null;
		}
		const tag = node.localName;
		if (tag === 'script' || tag === 'style' || tag === 'link' || tag === 'iframe' || tag === 'template') {
			return null;
		}
		const style = getComputedStyle(node);
		if (style.display === 'none') {
			return null;
		}

		let copy;
		if (tag === 'canvas') {
			copy = document.createElementNS(XHTML, 'img');
			try {
				copy.setAttribute('src', node.toDataURL());
			} catch {
				return null; // a canvas tainted by another origin
			}
		} else if (tag === 'img') {
			// a loaded image is read from its own pixels: its blob URL may be revoked already (the cursor's strip)
			const src = imageDataUrl(node);
			if (!src) {
				return null;
			}
			copy = document.createElementNS(XHTML, 'img');
			copy.setAttribute(src.startsWith('data:') ? 'src' : 'data-src', src);
		} else {
			copy = document.createElementNS(XHTML, node.namespaceURI === XHTML ? tag : 'div');
		}
		this.inline(copy, style, parent, node.namespaceURI === XHTML ? tag : 'div');

		if (tag === 'input' || tag === 'textarea') {
			if (node.type === 'checkbox' || node.type === 'radio') {
				if (node.checked) {
					copy.setAttribute('checked', '');
				}
			} else if (node.type !== 'password' && tag === 'input') {
				copy.setAttribute('value', node.value);
			} else if (tag === 'textarea') {
				copy.textContent = node.value;
			}
			if (node.type) {
				copy.setAttribute('type', node.type === 'password' ? 'password' : node.type);
			}
			return copy;
		}
		if (tag === 'canvas' || tag === 'img') {
			return copy;
		}

		// a scrolled box: its children moved up and left by the scroll, the box clipping them
		let into = copy;
		if (node.scrollTop || node.scrollLeft) {
			into = document.createElementNS(XHTML, 'div');
			into.setAttribute(
				'style',
				`position:relative;left:${-node.scrollLeft}px;top:${-node.scrollTop}px;width:100%;display:${style.display === 'flex' ? 'flex' : 'block'}`
			);
			copy.appendChild(into);
		}

		const before = this.pseudo(node, '::before', style);
		if (before) {
			into.appendChild(before);
		}
		const children = node.shadowRoot ? node.shadowRoot.childNodes : node.childNodes;
		for (let i = 0, count = children.length; i < count; ++i) {
			const child = this.copy(children[i], style);
			if (child) {
				into.appendChild(child);
			}
		}
		const after = this.pseudo(node, '::after', style);
		if (after) {
			into.appendChild(after);
		}
		return copy;
	}
}

/**
 * The page's @font-face rules, their sources as data URLs
 *
 * @return {Promise<string>}
 */
async function fontFaces() {
	const rules = [];
	for (const sheet of document.styleSheets) {
		let list;
		try {
			list = sheet.cssRules;
		} catch {
			continue; // another origin's sheet
		}
		for (const rule of list) {
			if (rule.type === CSSRule.FONT_FACE_RULE) {
				rules.push(rule.cssText);
			}
		}
	}
	const text = rules.join('\n');
	const urls = [...new Set([...text.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/g)].map(match => match[2]))].filter(
		url => !url.startsWith('data:')
	);
	const data = await Promise.all(urls.map(toDataUrl));
	return urls.reduce((css, url, i) => css.split(url).join(data[i] || ''), text);
}

/**
 * Draw the page's visible DOM, but for the elements left out, over a canvas
 *
 * @param {CanvasRenderingContext2D} context the canvas, the page's size times its device pixel ratio
 * @param {Set<Element>} skip elements not drawn (the scene canvas, already there)
 * @return {Promise<void>}
 */
export async function drawPage(context, skip) {
	const width = window.innerWidth;
	const height = window.innerHeight;
	const snapshot = new Snapshot();

	const root = document.createElementNS(XHTML, 'div');
	const body = getComputedStyle(document.body);
	for (const child of document.body.childNodes) {
		if (skip.has(child) || child === _sandbox) {
			continue;
		}
		const copy = snapshot.copy(child, body);
		if (copy) {
			root.appendChild(copy);
		}
	}
	// the images, read once each
	const urls = [...snapshot.urls.keys()];
	const images = root.querySelectorAll('img[data-src]');
	const [data, sources, fonts] = await Promise.all([
		Promise.all(urls.map(toDataUrl)),
		Promise.all([...images].map(img => toDataUrl(img.getAttribute('data-src')))),
		fontFaces()
	]);
	images.forEach((img, i) => {
		img.removeAttribute('data-src');
		if (sources[i]) {
			img.setAttribute('src', sources[i]);
		} else {
			img.remove(); // unreadable: not drawn, rather than a broken image's box
		}
	});
	const vars = urls.map((url, i) => `--u${i}:${data[i] ? `url("${data[i]}")` : 'none'};`).join('');

	// the body's own inherited text style, the page's size
	root.setAttribute(
		'style',
		`${vars}position:relative;overflow:hidden;width:${width}px;height:${height}px;margin:0;` +
			`font:${body.font};color:${body.color};line-height:${body.lineHeight}`
	);
	const fontStyle = document.createElementNS(XHTML, 'style');
	fontStyle.textContent = fonts;
	root.insertBefore(fontStyle, root.firstChild);

	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
		`<foreignObject x="0" y="0" width="100%" height="100%">${new XMLSerializer().serializeToString(root)}</foreignObject></svg>`;

	const image = new Image();
	image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
	await image.decode();
	context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
}

export default { drawPage };
