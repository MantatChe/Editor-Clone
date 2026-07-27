// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import DialogView from '../src/dialogview.js';

describe('reverse row 29970 / tinymce#10452 checkbox focus', () => {
	it('keeps focus on a clicked checkbox in a long modal and toggles it instead of resetting the first tabstop', () => {
		const dialog = new DialogView({ title: 'Long settings', modal: true });
		dialog.render();
		const input = document.createElement('input');
		input.setAttribute('aria-label', 'First tabstop');
		const spacer = document.createElement('div');
		spacer.style.height = '2000px';
		const checkbox = document.createElement('input');
		checkbox.type = 'checkbox';
		checkbox.setAttribute('aria-label', 'Last checkbox');
		dialog.element!.append(input, spacer, checkbox);
		document.body.append(dialog.element!);
		dialog.open();
		expect(document.activeElement).toBe(input);

		checkbox.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
		checkbox.focus();
		checkbox.click();

		expect(checkbox.checked).toBe(true);
		expect(document.activeElement).toBe(checkbox);
		dialog.destroy();
	});
});
