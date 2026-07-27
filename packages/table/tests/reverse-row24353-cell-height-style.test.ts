// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 24353 / tinymce#1578', () => {
	it('preserves explicitly allowed table cell width, height and text alignment styles', async () => {
		const editor = await TestEditor.create();

		editor.setData('<table><tr><td style="width:100px;height:30px;text-align:right"><p>cell</p></td></tr></table>');

		expect(editor.getData()).toBe(
			'<table><tr><td style="height:30px;width:100px;text-align:right"><p>cell</p></td></tr></table>',
		);
		await editor.destroy();
	});
});
