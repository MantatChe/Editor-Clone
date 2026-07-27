// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DialogView } from '../src/index.js';

describe('reverse row 23642 / tinymce#870 dialog word wrapping', () => {
	it('constrains dialog content to the viewport and allows long labels to wrap', () => {
		const dialog = new DialogView({ title: 'Long label dialog' });
		dialog.render();
		const label = document.createElement('label');
		label.textContent =
			'This is an intentionally long dialog label that should wrap inside the dialog instead of forcing the window wider than the viewport.';
		dialog.element!.appendChild(label);

		expect(dialog.element!.style.maxWidth).toBe('calc(100vw - 2rem)');
		expect(dialog.element!.style.overflowWrap).toBe('break-word');
		expect(dialog.element!.style.whiteSpace).toBe('normal');
		dialog.destroy();
	});
});
