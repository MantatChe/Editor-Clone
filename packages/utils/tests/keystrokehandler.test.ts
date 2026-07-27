// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import { KeystrokeHandler, parseKeystroke } from '../src/index.js';
import * as keyboard from '../src/keyboard.js';

describe('KeystrokeHandler edge cases', () => {
	it('rejects bindings of different code-length cleanly', () => {
		const handler = new KeystrokeHandler();
		handler.set('Ctrl+Shift+A', vi.fn());
		const event = new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true });
		Object.defineProperty(event, 'keyCode', { value: 'A'.charCodeAt(0) });
		expect(handler.press(event)).toBe(false);
	});
});

describe('KeystrokeHandler', () => {
	it('fires callback and preventDefault via cancel()', () => {
		const handler = new KeystrokeHandler();
		const prevent = vi.spyOn(KeyboardEvent.prototype, 'preventDefault');
		handler.set('Ctrl+A', (_event, cancel) => cancel());
		const event = new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true });
		Object.defineProperty(event, 'keyCode', { value: 'A'.charCodeAt(0) });
		expect(handler.press(event)).toBe(true);
		expect(prevent).toHaveBeenCalled();
		handler.destroy();
	});

	it('row 11849 / reference-editor#12307: Ctrl+B bindings work with user-event-style keyCode-less events', () => {
		const handler = new KeystrokeHandler();
		let hit = false;
		handler.set('Ctrl+B', (_event, cancel) => {
			hit = true;
			cancel();
		});
		const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true, cancelable: true });
		Object.defineProperty(event, 'keyCode', { value: 0 });
		Object.defineProperty(event, 'which', { value: 0 });

		expect(handler.press(event)).toBe(true);
		expect(hit).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		handler.destroy();
	});

	it('row 14153 / reference-editor#15850: special-character and numpad bindings use event.key over legacy keyCode', () => {
		const handler = new KeystrokeHandler();
		const hits: string[] = [];
		handler.set('=', () => {
			hits.push('equals');
		});
		handler.set('1', () => {
			hits.push('digit-one');
		});

		const equals = new KeyboardEvent('keydown', { key: '=', bubbles: true });
		Object.defineProperty(equals, 'keyCode', { value: 187 });
		const numpadOne = new KeyboardEvent('keydown', { key: '1', code: 'Numpad1', bubbles: true });
		Object.defineProperty(numpadOne, 'keyCode', { value: 97 });

		expect(handler.press(equals)).toBe(true);
		expect(handler.press(numpadOne)).toBe(true);
		expect(hits).toEqual(['equals', 'digit-one']);
		handler.destroy();
	});

	it('lets a matching callback decline handling', () => {
		const handler = new KeystrokeHandler();
		const event = new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true });
		Object.defineProperty(event, 'keyCode', { value: 'A'.charCodeAt(0) });
		handler.set('Ctrl+A', () => false);
		expect(handler.press(event)).toBe(false);
		expect(event.defaultPrevented).toBe(false);
		handler.destroy();
	});

	it('falls through to a lower-priority binding when a matching callback declines handling', () => {
		const handler = new KeystrokeHandler();
		const order: string[] = [];
		const event = new KeyboardEvent('keydown', { key: 'F10', altKey: true, bubbles: true, cancelable: true });
		Object.defineProperty(event, 'keyCode', { value: 0x79 });
		handler.set(
			'Alt+F10',
			() => {
				order.push('contextual');
				return false;
			},
			{ priority: 'highest' },
		);
		handler.set(
			'Alt+F10',
			(_event, cancel) => {
				order.push('floating');
				cancel();
				return true;
			},
			{ priority: 'high' },
		);

		expect(handler.press(event)).toBe(true);
		expect(order).toEqual(['contextual', 'floating']);
		expect(event.defaultPrevented).toBe(true);
		handler.destroy();
	});

	it('honors Ctrl! to suppress mac remap', () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		const handler = new KeystrokeHandler();
		let hit = false;
		handler.set('Ctrl!+B', () => {
			hit = true;
		});
		const event = new KeyboardEvent('keydown', {
			key: 'b',
			ctrlKey: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'keyCode', { value: 'B'.charCodeAt(0) });
		handler.press(event);
		expect(hit).toBe(true);
		vi.unstubAllGlobals();
	});

	it('skips non-matching bindings before a match', () => {
		const handler = new KeystrokeHandler();
		let hit = false;
		handler.set('Ctrl+B', vi.fn());
		handler.set('A', () => {
			hit = true;
		});
		const codes = parseKeystroke('A');
		const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true });
		Object.defineProperty(event, 'keyCode', { value: codes[codes.length - 1] });
		handler.press(event);
		expect(hit).toBe(true);
	});

	it('audit a11y M1: short-circuits when isComposing or keyCode 229', () => {
		const handler = new KeystrokeHandler();
		const callback = vi.fn();
		handler.set('Ctrl+B', callback);

		const composing = new KeyboardEvent('keydown', {
			key: 'b',
			ctrlKey: true,
			bubbles: true,
			isComposing: true,
		});
		expect(handler.press(composing)).toBe(false);
		expect(callback).not.toHaveBeenCalled();

		const ime = new KeyboardEvent('keydown', { key: 'Process', bubbles: true });
		Object.defineProperty(ime, 'keyCode', { value: 229 });
		expect(handler.press(ime)).toBe(false);
		expect(callback).not.toHaveBeenCalled();
	});

	it('audit perf M1: Map lookup calls keystrokeFromKeyboardEvent at most twice', () => {
		const handler = new KeystrokeHandler();
		for (let i = 0; i < 100; i++) {
			handler.set(`Ctrl+Shift+${String.fromCharCode(65 + (i % 26))}`, vi.fn());
		}
		const spy = vi.spyOn(keyboard, 'keystrokeFromKeyboardEvent');
		const event = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true });
		handler.press(event);
		expect(spy.mock.calls.length).toBeLessThanOrEqual(2);
		spy.mockRestore();
	});

	it('audit a11y M3: higher-priority binding wins on same keystroke', () => {
		const handler = new KeystrokeHandler();
		const order: string[] = [];
		handler.set('Ctrl+B', () => order.push('normal'));
		handler.set('Ctrl+B', () => order.push('high'), { priority: 'high' });

		const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true });
		Object.defineProperty(event, 'keyCode', { value: 'B'.charCodeAt(0) });
		handler.press(event);
		expect(order).toEqual(['high']);
	});

	it('audit a11y A1: metaKey+B fires Ctrl+B binding on macOS', () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		const handler = new KeystrokeHandler();
		let hit = false;
		handler.set('Ctrl+B', () => {
			hit = true;
		});
		const event = new KeyboardEvent('keydown', {
			key: 'b',
			metaKey: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'keyCode', { value: 'B'.charCodeAt(0) });
		expect(handler.press(event)).toBe(true);
		expect(hit).toBe(true);
		vi.unstubAllGlobals();
	});

	it('audit a11y A1: ctrlKey+B still fires on macOS', () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		const handler = new KeystrokeHandler();
		let hit = false;
		handler.set('Ctrl+B', () => {
			hit = true;
		});
		const event = new KeyboardEvent('keydown', {
			key: 'b',
			ctrlKey: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'keyCode', { value: 'B'.charCodeAt(0) });
		expect(handler.press(event)).toBe(true);
		expect(hit).toBe(true);
		vi.unstubAllGlobals();
	});

	it('audit a11y A1: metaKey+B does not fire Ctrl+B binding on Linux', () => {
		vi.stubGlobal('navigator', { platform: 'Linux x86_64' });
		const handler = new KeystrokeHandler();
		const callback = vi.fn();
		handler.set('Ctrl+B', callback);
		const event = new KeyboardEvent('keydown', {
			key: 'b',
			metaKey: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'keyCode', { value: 'B'.charCodeAt(0) });
		expect(handler.press(event)).toBe(false);
		expect(callback).not.toHaveBeenCalled();
		vi.unstubAllGlobals();
	});

	it('matches explicit keystroke codes', () => {
		const handler = new KeystrokeHandler();
		let hit = false;
		handler.set('A', () => {
			hit = true;
		});
		const codes = parseKeystroke('A');
		const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true });
		Object.defineProperty(event, 'keyCode', { value: codes[codes.length - 1] });
		handler.press(event);
		expect(hit).toBe(true);
	});
});
