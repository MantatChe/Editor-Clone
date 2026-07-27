// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_CELL, TABLE_COLUMN_WIDTHS } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function table(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function cellAt(editor: TestEditor, rowIndex: number, columnIndex: number): model.Element {
	const row = table(editor).getChild(rowIndex) as model.Element;
	const cells = [...row.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_CELL,
	);
	return cells[columnIndex]!;
}

function selectCell(editor: TestEditor, rowIndex: number, columnIndex: number): void {
	const cell = cellAt(editor, rowIndex, columnIndex);
	editor.model.change(writer => writer.setSelection(writer.createPositionAt(cell, 0)));
	for (const commandName of ['insertTableColumnRight', 'deleteTableColumn', 'resizeTableColumn']) {
		editor.commands.get(commandName)?.refresh();
	}
}

describe('reverse row 28135 / tinymce#6025 column widths after structural changes', () => {
	it('removes deleted columns from stored width metadata before resizing remaining columns', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><colgroup><col style="width:40px"><col style="width:60px"></colgroup><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
		);
		const tableElement = table(editor);
		selectCell(editor, 0, 0);

		editor.execute('insertTableColumnRight');
		expect(tableElement.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['40px', '', '60px']);
		editor.execute('deleteTableColumn');
		expect(tableElement.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['40px', '60px']);

		selectCell(editor, 0, 1);
		editor.execute('resizeTableColumn', { column: 1, width: '90px' });

		expect(tableElement.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['40px', '90px']);
		expect(editor.getData()).toContain('<colgroup><col style="width:40px"><col style="width:90px"></colgroup>');
		await editor.destroy();
	});
});
