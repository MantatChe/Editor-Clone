// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_COLUMN_WIDTHS, TABLE } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19609 / reference-editor#19609', () => {
	it('keeps a nested table column resize scoped to the child table', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>Outer</p><table><tr><td><p>Nested A</p></td><td><p>Nested B</p></td></tr></table></td></tr></table>',
		);
		const outerTable = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const outerCell = (outerTable.getChild(0) as model.Element).getChild(0) as model.Element;
		const nestedTable = [...outerCell.getChildren()].find(
			child => child instanceof model.Element && child.name === TABLE,
		) as model.Element;
		const nestedCell = (nestedTable.getChild(0) as model.Element).getChild(0) as model.Element;
		const nestedParagraph = nestedCell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedParagraph, 'end')));

		editor.execute('resizeTableColumn', { column: 0, width: '90px' });

		expect(outerTable.getAttribute(TABLE_COLUMN_WIDTHS)).toBeUndefined();
		expect(nestedTable.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['90px']);
		await editor.destroy();
	});
});
