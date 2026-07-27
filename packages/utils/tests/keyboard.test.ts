// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import {
	getEnvKeystroke,
	isImeCompositionKeyEvent,
	isMacOs,
	keystrokeFromKeyboardEvent,
	parseKeystroke,
} from '../src/keyboard.js';

describe('keyboard', () => {
	it('parseKeystroke handles modifiers and Ctrl!', () => {
		const codes = parseKeystroke('Ctrl!+Shift+A');
		expect(codes.length).toBeGreaterThan(2);
	});

	it('getEnvKeystroke remaps Ctrl on mac', () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		expect(getEnvKeystroke('Ctrl+B')).toBe('Cmd+B');
		expect(getEnvKeystroke('Ctrl!+B')).toContain('Ctrl');
		vi.unstubAllGlobals();
	});

	it('row 12838 / reference-editor#13812: Chrome on iOS external keyboard is treated as Mac-like for tooltips', () => {
		vi.stubGlobal('navigator', {
			platform: 'Linux armv8l',
			userAgent:
				'Mozilla/5.0 (iPad; CPU OS 16_4 like Mac OS X) AppleWebKit/605.1.15 ' +
				'(KHTML, like Gecko) CriOS/111.0.5563.101 Mobile/15E148 Safari/604.1',
			maxTouchPoints: 5,
		});

		expect(isMacOs()).toBe(true);
		expect(getEnvKeystroke('Ctrl+B')).toBe('Cmd+B');
		vi.unstubAllGlobals();
	});

	it('row 11177 / reference-editor#11367: getEnvKeystroke renders arrow keys as glyphs for tooltips', () => {
		expect(getEnvKeystroke('Ctrl+ArrowDown')).toBe('Ctrl+↓');
		expect(getEnvKeystroke('Alt+arrowleft')).toBe('Alt+←');
		expect(getEnvKeystroke('Shift+ArrowRight')).toBe('Shift+→');
		expect(getEnvKeystroke('ArrowUp')).toBe('↑');
	});

	it('isMacOs detects mac platforms', () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		expect(isMacOs()).toBe(true);
		vi.unstubAllGlobals();
	});

	it('keystrokeFromKeyboardEvent encodes modifiers', () => {
		const event = new KeyboardEvent('keydown', {
			key: 'b',
			ctrlKey: true,
			shiftKey: true,
			bubbles: true,
		});
		const codes = keystrokeFromKeyboardEvent(event, true);
		expect(codes.length).toBeGreaterThan(1);
	});

	it('isMacOs returns false without navigator', () => {
		vi.stubGlobal('navigator', undefined);
		expect(isMacOs()).toBe(false);
		vi.unstubAllGlobals();
	});

	it('keystrokeFromKeyboardEvent handles mac meta and named keys', () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		const macEvent = new KeyboardEvent('keydown', {
			key: 'Tab',
			metaKey: true,
			bubbles: true,
		});
		expect(keystrokeFromKeyboardEvent(macEvent, true).length).toBeGreaterThan(1);
		vi.unstubAllGlobals();
	});

	it('uses browser key codes for function-key accelerators', () => {
		const expected = parseKeystroke('Alt+F10');
		const event = new KeyboardEvent('keydown', {
			key: 'F10',
			altKey: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'keyCode', { value: 0x79 });
		expect(keystrokeFromKeyboardEvent(event, true)).toEqual(expected);
	});

	it('row 11849 / reference-editor#12307: derives shortcut codes from standard key data when keyCode is absent', () => {
		const event = new KeyboardEvent('keydown', {
			key: 'b',
			ctrlKey: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'keyCode', { value: 0 });
		Object.defineProperty(event, 'which', { value: 0 });

		expect(keystrokeFromKeyboardEvent(event, true)).toEqual(parseKeystroke('Ctrl+B'));
	});

	it('detects IME composition using standards-based keyboard fields before legacy key codes', () => {
		expect(isImeCompositionKeyEvent(new KeyboardEvent('keydown', { key: 'Process' }))).toBe(true);
		expect(isImeCompositionKeyEvent(new KeyboardEvent('keydown', { key: 'b' }))).toBe(false);
	});
});
