// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_CELL_HEADER } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19635 / reference-editor#19635', () => {
	it('treats td cells inside thead as header cells', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><thead><tr><td>Items</td><th>Price</th></tr></thead><tbody><tr><td>Pen</td><td>1</td></tr></tbody></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const headerRow = table.getChild(0) as model.Element;
		const firstHeaderCell = headerRow.getChild(0) as model.Element;

		expect(firstHeaderCell.getAttribute(TABLE_CELL_HEADER)).toBe(true);
		expect(editor.getData()).toContain('<thead><tr><th scope="col"><p>Items</p></th><th scope="col"><p>Price</p></th></tr></thead>');
		await editor.destroy();
	});
});
