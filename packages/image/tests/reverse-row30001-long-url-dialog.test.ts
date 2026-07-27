// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import ImageInsertUrlDialogView from '../src/insertviaurl/imageinserturldialogview.js';

describe('reverse row 30001 / tinymce#10619 long image URL dialog positioning', () => {
	it('keeps the URL field constrained to its dialog without creating a displaced popover', () => {
		const dialog = new ImageInsertUrlDialogView(undefined);
		dialog.set('isEnabled', true);
		dialog.render();
		document.body.appendChild(dialog.element!);

		try {
			dialog.open();
			const panel = dialog.element!.querySelector<HTMLElement>('.ck-image-insert-url-dialog__panel')!;
			const input = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Image URL"]')!;
			const initialPosition = {
				top: panel.style.top,
				left: panel.style.left,
				position: panel.style.position,
			};

			input.value = `https://cdn.example.test/${'very-long-segment/'.repeat(400)}image.png`;
			input.dispatchEvent(new Event('input', { bubbles: true }));

			expect(input.style.width).toBe('100%');
			expect(input.style.boxSizing).toBe('border-box');
			expect({
				top: panel.style.top,
				left: panel.style.left,
				position: panel.style.position,
			}).toEqual(initialPosition);
			expect(dialog.element!.querySelector('[role="tooltip"], .ck-image-url-popover')).toBeNull();
		} finally {
			dialog.destroy();
		}
	});
});
