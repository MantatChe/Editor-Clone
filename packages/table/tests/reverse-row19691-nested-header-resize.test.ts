// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE, TABLE_COLUMN_WIDTHS } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 19691 / reference-editor#19691', () => {
	it('does not resize the outer table when the nested header column is resized', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>Outer</p><table><thead><tr><th><p>Nested header</p></th><th><p>Second</p></th></tr></thead><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table></td></tr></table>',
		);
		const outerTable = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const outerCell = (outerTable.getChild(0) as model.Element).getChild(0) as model.Element;
		const nestedTable = [...outerCell.getChildren()].find(
			child => child instanceof model.Element && child.name === TABLE,
		) as model.Element;
		const nestedHeader = (nestedTable.getChild(0) as model.Element).getChild(0) as model.Element;
		const nestedParagraph = nestedHeader.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedParagraph, 'end')));

		editor.execute('resizeTableColumn', { column: 0, width: '90px' });

		expect(outerTable.getAttribute(TABLE_COLUMN_WIDTHS)).toBeUndefined();
		expect(nestedTable.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['90px']);
		await editor.destroy();
	});
});
