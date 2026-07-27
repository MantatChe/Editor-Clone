// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 24387 / tinymce#1613', () => {
	it('serializes an all-cells merge as a physical 1x1 table without redundant spans or empty rows', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>a</p></td><td><p>b</p></td></tr><tr><td><p>c</p></td><td><p>d</p></td></tr></table>');
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
		editor.execute('mergeTableCells');

		expect(editor.getData()).toBe('<table><tr><td><p>a</p><p>b</p><p>c</p><p>d</p></td></tr></table><p></p>');
		await editor.destroy();
	});
});
