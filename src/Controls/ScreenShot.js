/**
 * Controls/ScreenShot.js
 *
 * ScreenShot Manager
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 *
 * @author Vincent Thibault
 */

import Client from 'Core/Client.js';
import { drawPage } from 'Utils/DomRaster.js';
import KEYS from 'Controls/KeyEventHandler.js';
import ChatBox from 'UI/Components/ChatBox/ChatBox.js';
import Session from 'Engine/SessionStorage.js';
import Renderer from 'Renderer/Renderer.js';

/**
 * Initiate methods
 */
class ScreenShot {
	/**
	 * Take a ScreenShot
	 */
	static take() {
		if (!ChatBox.ui) {
			return; //UI not loaded yet, cant display screenshot
		}

		if (ScreenShot.busy) {
			return;
		}
		ScreenShot.busy = true;

		// The client saves its back buffer after Present (CMode::TakeScreenshot): the scene, then the windows
		// (g_windowMgr.DrawWindows) and the cursor. Here: the scene canvas, read right after a frame while its drawing
		// buffer is still whole, then the page's visible interface and cursor over it (DomRaster). Login screens have
		// no scene: the page alone, on black.
		const scene = Renderer.rendering && Renderer.canvas && Renderer.canvas.parentNode ? Renderer.canvas : null;
		const compose = source => {
			const dpr = window.devicePixelRatio || 1;
			const canvas = document.createElement('canvas');
			canvas.width = source ? source.width : Math.round(window.innerWidth * dpr);
			canvas.height = source ? source.height : Math.round(window.innerHeight * dpr);
			const context = canvas.getContext('2d');
			if (source) {
				context.drawImage(source, 0, 0);
			} else {
				context.fillStyle = 'black';
				context.fillRect(0, 0, canvas.width, canvas.height);
			}
			drawPage(context, new Set(source ? [source] : []))
				.catch(error => console.warn('[ScreenShot] the interface could not be drawn:', error))
				.then(() => ScreenShot.process(canvas))
				.finally(() => {
					ScreenShot.busy = false;
				});
		};

		if (scene) {
			Renderer.frameReaders.push(compose);
		} else {
			compose(null);
		}
	}

	/**
	 * Process ScreenShot
	 *
	 * @param {canvasElement} canvas
	 */
	static process(canvas) {
		const context = canvas.getContext('2d');
		const date = ScreenShot.stamp(new Date());

		// CMode::TakeScreenshot draws the stamp at (4, height - 16) in the client's 12 px font, black at the four
		// neighbouring pixels, then white over them (DrawBackBufferText)
		context.font = '12px Gulim, Dotum, Arial, sans-serif';
		context.textBaseline = 'top';
		const y = canvas.height - 16;
		context.fillStyle = 'black';
		context.fillText(date, 5, y);
		context.fillText(date, 3, y);
		context.fillText(date, 4, y + 1);
		context.fillText(date, 4, y - 1);
		context.fillStyle = 'white';
		context.fillText(date, 4, y);

		// CRendererDX9::SaveLogo: scr_logo.bmp flush with the bottom right corner
		Client.loadFile(
			'data/texture/scr_logo.bmp',
			url => {
				const img = new Image();
				img.decoding = 'async';
				img.src = url;
				img.onload = () => {
					context.drawImage(img, canvas.width - img.width, canvas.height - img.height);
					ScreenShot.display(canvas, date);
				};
			},
			() => {
				ScreenShot.display(canvas, date);
			}
		);
	}

	/**
	 * The client's stamp: "%d/%02d/%02d/%s  %02d: %02d: %02d" with the English day name (CMode::TakeScreenshot)
	 *
	 * @param {Date} time local time
	 * @returns {string}
	 */
	static stamp(time) {
		const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
		const two = n => String(n).padStart(2, '0');
		return (
			`${time.getFullYear()}/${two(time.getMonth() + 1)}/${two(time.getDate())}/${days[time.getDay()]}  ` +
			`${two(time.getHours())}: ${two(time.getMinutes())}: ${two(time.getSeconds())}`
		);
	}

	/**
	 * The client's file name: "screen" + the server name (\ / : * ? " < > | made _) + a three-digit counter + ".jpg"
	 *
	 * @returns {string}
	 */
	static fileName() {
		const server = String(Session.ServerName || '').replace(/[\\/:*?"<>|]/g, '_');
		return `screen${server}${String(ScreenShot.index++).padStart(3, '0')}.jpg`;
	}

	/**
	 * Display the ScreenShot, this method is ment to be replaced by plugins if wanted.
	 *
	 * @param {canvasElement} canvas
	 */
	static display(canvas) {
		const name = ScreenShot.fileName();
		canvas.toBlob(
			blob => {
				const url = window.URL.createObjectURL(blob);
				// "<path> is Saved." in green (UIM_PUSHINTOCHATHISTORY, 0xFF00); here a link to save it
				ChatBox.addText(
					`<a style="color:#00FF00" download="${name}" href="${url}" target="_blank">${name}</a><span style="color:#00FF00"> is Saved.</span>`,
					ChatBox.TYPE.PUBLIC,
					ChatBox.FILTER.PUBLIC_LOG,
					null,
					true
				);
			},
			'image/jpeg',
			0.9
		);
	}
}

/** g_screenshotIndex */
ScreenShot.index = 0;

/** a screenshot is being made: the key again does nothing until it is saved */
ScreenShot.busy = false;

/**
 * Key Listener: Print Screen and Scroll Lock as in the client (UIWindowMgr::ProcessKeyDown), Alt+P kept for
 * browsers that keep Print Screen to themselves
 */
window.addEventListener('keydown', event => {
	if (event.which === KEYS.SCROLL || (KEYS.ALT && event.which === KEYS.P)) {
		ScreenShot.take();
		event.stopImmediatePropagation();
		event.preventDefault();
	}
});
// Print Screen reaches the page only as a key up in most browsers
window.addEventListener('keyup', event => {
	if (event.which === KEYS.SNAPSHOT) {
		ScreenShot.take();
		event.stopImmediatePropagation();
		event.preventDefault();
	}
});

/**
 * Export
 */
export default ScreenShot;
