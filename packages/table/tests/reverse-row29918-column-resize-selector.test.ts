// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_CELL, TABLE_COLUMN_WIDTHS } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function selectFirstCell(editor: TestEditor, table: model.Element): void {
	const row = table.getChild(0) as model.Element;
	const cell = [...row.getChildren()].find(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_CELL,
	)!;
	editor.model.change(writer => writer.setSelection(writer.createPositionAt(cell, 0)));
	editor.commands.get('resizeTableColumn')!.refresh();
}

describe('reverse exact row 29918 / tinymce#10215', () => {
	it('applies the resize selector per table instead of disabling every table', async () => {
		const editor = await TestEditor.create({
			table: {
				columnResize: {
					selector: 'table:not(.second-table-class-name)',
				},
			},
		});
		editor.setData(
			'<table class="second-table-class-name"><tr><td><p>Excluded A</p></td><td><p>Excluded B</p></td></tr></table>' +
				'<table><tr><td><p>Resizable A</p></td><td><p>Resizable B</p></td></tr></table>',
		);
		const root = editor.model.getRoot('main')!;
		const excludedTable = root.getChild(0) as model.Element;
		const resizableTable = root.getChild(1) as model.Element;
		const command = editor.commands.get('resizeTableColumn')!;

		selectFirstCell(editor, excludedTable);
		expect(command.isEnabled).toBe(false);
		editor.execute('resizeTableColumn', { column: 0, width: '120px' });
		expect(excludedTable.getAttribute(TABLE_COLUMN_WIDTHS)).toBeUndefined();

		selectFirstCell(editor, resizableTable);
		expect(command.isEnabled).toBe(true);
		editor.execute('resizeTableColumn', { column: 0, width: '120px' });
		expect(resizableTable.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['120px']);

		await editor.destroy();
	});
});
