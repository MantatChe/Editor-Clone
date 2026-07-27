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
	return [...row.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_CELL,
	)[columnIndex]!;
}

function selectCell(editor: TestEditor, rowIndex: number, columnIndex: number): void {
	const cell = cellAt(editor, rowIndex, columnIndex);
	editor.model.change(writer => writer.setSelection(writer.createPositionAt(cell, 0)));
	for (const commandName of ['insertTableColumnRight', 'insertTableColumnLeft']) {
		editor.commands.get(commandName)?.refresh();
	}
}

describe('reverse row 27796 / tinymce#5317 column insertion width distribution', () => {
	it('redistributes equal percentage table columns when a column is inserted', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><colgroup><col style="width:33.3333%"><col style="width:33.3333%"><col style="width:33.3334%"></colgroup><tr><td><p>A</p></td><td><p>B</p></td><td><p>C</p></td></tr></table>',
		);
		const tableElement = table(editor);
		selectCell(editor, 0, 0);

		editor.execute('insertTableColumnRight');

		expect(tableElement.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['25%', '25%', '25%', '25%']);
		expect(editor.getData()).toContain(
			'<colgroup><col style="width:25%"><col style="width:25%"><col style="width:25%"><col style="width:25%"></colgroup>',
		);
		await editor.destroy();
	});
});
