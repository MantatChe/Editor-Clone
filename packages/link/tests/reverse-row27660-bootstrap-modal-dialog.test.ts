// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import LinkDialogView from '../src/linkdialogview.js';

describe('reverse row 27660 / tinymce#5169 bootstrap modal dialog focus', () => {
	it('keeps a portalled link dialog inside the containing modal so focus traps accept inputs', () => {
		const modal = document.createElement('div');
		modal.setAttribute('role', 'dialog');
		modal.setAttribute('tabindex', '-1');
		modal.style.overflow = 'hidden';
		document.body.appendChild(modal);

		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		dialog.set('isEnabled', true);
		modal.appendChild(dialog.element!);

		dialog.open();

		const panel = document.querySelector<HTMLElement>('.ck-link-dialog__panel')!;
		const input = panel.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		expect(panel.parentElement).toBe(modal);
		expect(modal.contains(input)).toBe(true);
		expect(document.activeElement).toBe(input);

		dialog.destroy();
		modal.remove();
	});
});
