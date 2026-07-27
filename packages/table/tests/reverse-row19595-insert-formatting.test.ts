// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	TABLE_CELL_BACKGROUND,
	TABLE_CELL_BORDER,
	TABLE_CELL_WIDTH,
	TABLE_CELL,
	TABLE_ROW,
	TABLE,
} from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19595 / reference-editor#19595', () => {
	it('copies presentation attributes when inserting a row', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td style="background-color:#ffeeaa;border:1px solid red;width:40%"><p>A</p></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstRow = table.getChild(0) as model.Element;
		const firstCell = firstRow.getChild(0) as model.Element;
		const paragraph = firstCell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('insertTableRowBelow');

		const insertedRow = table.getChild(1) as model.Element;
		const insertedCell = insertedRow.getChild(0) as model.Element;
		expect(insertedRow.name).toBe(TABLE_ROW);
		expect(insertedCell.name).toBe(TABLE_CELL);
		expect(insertedCell.getAttribute(TABLE_CELL_BACKGROUND)).toBe('#ffeeaa');
		expect(insertedCell.getAttribute(TABLE_CELL_BORDER)).toBe('1px solid red');
		expect(insertedCell.getAttribute(TABLE_CELL_WIDTH)).toBe('40%');
		await editor.destroy();
	});
});
