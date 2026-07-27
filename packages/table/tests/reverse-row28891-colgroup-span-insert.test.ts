// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';
import { TABLE_CELL } from '../src/index.js';

function firstTable(editor: TestEditor): model.Element {
	return [...editor.model.getRoot('main')!.getChildren()].find(
		(child): child is model.Element => child instanceof model.Element && child.name === 'table',
	)!;
}

function selectCell(editor: TestEditor, rowIndex: number, cellIndex: number): void {
	editor.model.change(writer => {
		const table = firstTable(editor);
		const row = table.getChild(rowIndex) as model.Element;
		const cell = row.getChild(cellIndex) as model.Element;
		expect(cell.name).toBe(TABLE_CELL);
		const paragraph = cell.getChild(0) as model.Element;
		writer.setSelection(writer.createPositionAt(paragraph, 0));
	});
}

describe('reverse row 28891 / tinymce#7507', () => {
	it('expands colgroup span columns before inserting a table column', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><colgroup><col style="width:20%" span="2"><col style="width:30%" span="2"></colgroup><tr><td>A</td><td>B</td><td>C</td><td>D</td></tr></table>',
		);
		selectCell(editor, 0, 3);

		editor.execute('insertTableColumnLeft');
		await Promise.resolve();

		const data = editor.getData();
		expect(data).toContain('<td><p></p></td><td><p>D</p></td>');
		expect(data.match(/<td/g)).toHaveLength(5);
		expect(data.match(/<col\b/g)).toHaveLength(5);
		expect(data).not.toContain('span=');
		await editor.destroy();
	});
});
