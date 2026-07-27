// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table, TABLE_CELL_SELECTED } from '../../table/src/index.js';
import { Indent, TestEditor } from './_helpers.js';

describe('reverse row 26956 / tinymce#4397', () => {
	it('applies indent formatting to every selected table cell', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, Indent]);
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(table)));
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		expect(selectedCellCount(table)).toBe(2);

		editor.execute('indent');

		expect(editor.getData()).toBe(
			'<table><tr><td><p style="margin-left:40px">A</p></td><td><p style="margin-left:40px">B</p></td></tr></table>',
		);
		await editor.destroy();
	});
});

function selectedCellCount(table: model.Element): number {
	let out = 0;
	for (const row of table.getChildren()) {
		if (!(row instanceof model.Element)) continue;
		for (const cell of row.getChildren()) {
			if (cell instanceof model.Element && cell.getAttribute(TABLE_CELL_SELECTED) === true) out++;
		}
	}
	return out;
}
