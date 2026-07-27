// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_CELL } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28105 / tinymce#5952', () => {
	it('keeps the caret in the surviving neighboring cell after deleting the last row', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const lastCell = (table.getChild(1) as model.Element).getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(lastCell.getChild(0) as model.Element, 0)));
		editor.execute('deleteTableRow');
		const position = editor.model.selection.getFirstPosition();
		const selectedCell = position?.parent.parent;
		expect(selectedCell).toBeInstanceOf(model.Element);
		if (!(selectedCell instanceof model.Element)) return;
		expect(selectedCell.name).toBe(TABLE_CELL);
		const paragraph = selectedCell.getChild(0);
		expect(paragraph).toBeInstanceOf(model.Element);
		if (!(paragraph instanceof model.Element)) return;
		const text = paragraph.getChild(0);
		expect(text).toBeInstanceOf(model.Text);
		if (!(text instanceof model.Text)) return;
		expect(text.data).toBe('B');
		await editor.destroy();
	});
});
