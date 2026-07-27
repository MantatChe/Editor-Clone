// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Rect } from '../src/index.js';

describe('issue corpus row 16122 / reference-editor#19707', () => {
	it('crops an element through a relative overflow-visible ancestor by its scrolling parent', () => {
		const scroller = document.createElement('div');
		const relative = document.createElement('div');
		const absolute = document.createElement('div');
		const target = document.createElement('div');
		scroller.style.overflow = 'scroll';
		relative.style.position = 'relative';
		relative.style.overflow = 'visible';
		absolute.style.position = 'absolute';
		absolute.style.overflow = 'visible';
		scroller.append(relative);
		relative.append(absolute);
		absolute.append(target);
		document.body.append(scroller);
		Object.defineProperty(scroller, 'getBoundingClientRect', {
			configurable: true,
			value: () => ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }),
		});
		Object.defineProperty(target, 'getBoundingClientRect', {
			configurable: true,
			value: () => ({ left: 80, top: 80, right: 140, bottom: 140, width: 60, height: 60 }),
		});

		try {
			const visible = new Rect(target).getVisible();

			expect(visible).not.toBeNull();
			expect(visible?.left).toBe(80);
			expect(visible?.top).toBe(80);
			expect(visible?.right).toBe(100);
			expect(visible?.bottom).toBe(100);
		} finally {
			scroller.remove();
		}
	});
});
