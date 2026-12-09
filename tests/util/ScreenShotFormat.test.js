import { describe, it, expect, vi } from 'vitest';

vi.mock('Core/Client.js', () => ({ default: { loadFile: () => {} } }));
vi.mock('Vendors/html2canvas.js', () => ({ default: () => {} }));
vi.mock('Controls/KeyEventHandler.js', () => ({ default: { SCROLL: 145, SNAPSHOT: 44, P: 80, ALT: false } }));
vi.mock('UI/Components/ChatBox/ChatBox.js', () => ({ default: {} }));
vi.mock('Renderer/Renderer.js', () => ({ default: { frameReaders: [] } }));
vi.mock('Engine/SessionStorage.js', () => ({ default: { ServerName: 'Local: rAthena/2026' } }));

const { default: ScreenShot } = await import('Controls/ScreenShot.js');

describe('ScreenShot (CMode::TakeScreenshot)', () => {
	it('stamps "%d/%02d/%02d/%s  %02d: %02d: %02d" with the day name', () => {
		// 2026-03-05 is a Thursday
		expect(ScreenShot.stamp(new Date(2026, 2, 5, 7, 4, 9))).toBe('2026/03/05/Thursday  07: 04: 09');
	});

	it('names the file screen<server><3-digit counter>.jpg with path characters made _', () => {
		ScreenShot.index = 0;
		expect(ScreenShot.fileName()).toBe('screenLocal_ rAthena_2026000.jpg');
		expect(ScreenShot.fileName()).toBe('screenLocal_ rAthena_2026001.jpg');
	});
});
