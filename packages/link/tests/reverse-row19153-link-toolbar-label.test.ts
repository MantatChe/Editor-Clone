// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import LinkDialogView from '../src/linkdialogview.js';

describe('reverse row 19153 / reference-editor#19153', () => {
	it('labels the link editing balloon as Link toolbar instead of Editor toolbar', () => {
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.open();

		const panel = dialog.element!.querySelector<HTMLElement>('.ck-link-dialog__panel')!;
		expect(panel.getAttribute('aria-label')).toBe('Link toolbar');
		expect(panel.getAttribute('aria-label')).not.toBe('Editor toolbar');
		dialog.destroy();
	});
});
