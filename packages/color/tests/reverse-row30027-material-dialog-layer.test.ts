// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import ColorDropdownView from '../src/colordropdownview.js';

describe('reverse row 30027 / tinymce#10808 color control inside a host dialog', () => {
	it('uses native color controls without a portalled custom dialog that can fall behind the host modal', () => {
		const materialDialog = document.createElement('div');
		materialDialog.setAttribute('role', 'dialog');
		materialDialog.style.zIndex = '1300';
		document.body.appendChild(materialDialog);

		const color = new ColorDropdownView(
			undefined,
			[
				{ title: 'Red', model: '#ff0000' },
				{ title: 'Blue', model: '#0000ff' },
			],
			{ allowCustomColor: true },
		);
		color.set('label', 'Font color');
		color.render();
		materialDialog.appendChild(color.element!);

		try {
			expect(color.element?.querySelector('select[aria-label="Font color"]')).not.toBeNull();
			expect(color.element?.querySelector('input[type="color"]')).not.toBeNull();
			expect(document.body.querySelector('.ck-color-dialog, .ck-color-dropdown__panel')).toBeNull();
			expect(materialDialog.contains(color.element)).toBe(true);
		} finally {
			color.destroy();
			materialDialog.remove();
		}
	});
});
