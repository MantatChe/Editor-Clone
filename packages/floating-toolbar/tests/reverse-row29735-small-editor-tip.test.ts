// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { FloatingToolbarView } from '../src/index.js';

describe('row 29735 / tinymce#9693: small-editor selection-toolbar pointer', () => {
	it('keeps the pointer outside the toolbar after flipping below a near-top selection', () => {
		const view = new FloatingToolbarView(undefined);
		view.render();
		document.body.appendChild(view.element!);

		view.open({
			rect: new DOMRect(80, 4, 40, 18),
			containerRect: new DOMRect(0, 0, 240, 56),
			viewportWidth: 240,
			viewportHeight: 120,
			offset: 8,
		});

		expect(view.lastPosition?.placement).toBe('bottom');
		const tip = view.element!.querySelector<HTMLElement>('.ck-floating-toolbar__tip');
		expect(tip).toBeTruthy();
		expect(tip!.style.top).toBe('-5px');
		expect(tip!.style.bottom).toBe('');
		view.destroy();
	});
});
