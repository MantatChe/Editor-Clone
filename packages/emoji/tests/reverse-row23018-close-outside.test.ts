// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import EmojiDialogView from '../src/emojidialogview.js';

describe('reverse row 23018 / slab/quill#4277 emoji dialog outside click dismissal', () => {
	it('closes the emoji toolbar dialog when the user clicks outside it', () => {
		const dialog = new EmojiDialogView(undefined);
		dialog.render();
		document.body.appendChild(dialog.element!);

		dialog.open();
		expect(dialog.isOpen()).toBe(true);

		document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

		expect(dialog.isOpen()).toBe(false);
		dialog.destroy();
	});
});
