// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 26435 / tinymce#3803 delete row with rowspan', () => {
	it('keeps a row-spanned cell by moving its anchor down when deleting its first row', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td rowspan="3"><p>A</p></td><td><p>B1</p></td><td><p>C1</p></td></tr>' +
				'<tr><td><p>B2</p></td><td><p>C2</p></td></tr>' +
				'<tr><td><p>B3</p></td><td><p>C3</p></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstRow = table.getChild(0) as model.Element;
		const b1 = firstRow.getChild(1) as model.Element;
		const paragraph = b1.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute('deleteTableRow');

		expect(editor.getData()).toBe(
			'<table><tr><td rowspan="2"><p>A</p></td><td><p>B2</p></td><td><p>C2</p></td></tr>' +
				'<tr><td><p>B3</p></td><td><p>C3</p></td></tr></table><p></p>',
		);
		await editor.destroy();
	});
});
