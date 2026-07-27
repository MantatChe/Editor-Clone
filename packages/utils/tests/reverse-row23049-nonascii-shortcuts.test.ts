// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { keystrokeFromKeyboardEvent, parseKeystroke } from '../src/keyboard.js';
import { KeystrokeHandler } from '../src/keystrokehandler.js';

describe('global row 23049 / quill#4320 non-ASCII keyboard layout shortcuts', () => {
	it('matches Ctrl+B by physical KeyB when Firefox reports a non-ASCII printable key', () => {
		const event = new KeyboardEvent('keydown', {
			key: 'и',
			code: 'KeyB',
			ctrlKey: true,
			bubbles: true,
			cancelable: true,
		});

		expect(keystrokeFromKeyboardEvent(event, true)).toEqual(parseKeystroke('Ctrl+B'));
	});

	it('prefers the shortcut physical key over the printable layout key when a modifier is pressed', () => {
		const handler = new KeystrokeHandler();
		const handled: string[] = [];
		handler.set('Ctrl+B', () => {
			handled.push('bold');
		});
		handler.set('Ctrl+X', () => {
			handled.push('cut');
		});

		const event = new KeyboardEvent('keydown', {
			key: 'x',
			code: 'KeyB',
			ctrlKey: true,
			bubbles: true,
			cancelable: true,
		});

		expect(handler.press(event)).toBe(true);
		expect(handled).toEqual(['bold']);
	});

	it('does not remap ordinary unmodified text entry by physical code', () => {
		const event = new KeyboardEvent('keydown', {
			key: 'и',
			code: 'KeyB',
			bubbles: true,
			cancelable: true,
		});

		expect(keystrokeFromKeyboardEvent(event, true)).not.toEqual(parseKeystroke('B'));
	});
});
