// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7846 / reference-editor#6429', () => {
	it('removes the last row cell without leaving an empty row when focus is in cell 3', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td rowspan="2"><p>1</p></td><td><p>2</p></td></tr><tr><td><p>3</p></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const lastRow = table.getChild(1) as model.Element;
		const cell3 = lastRow.getChild(0) as model.Element;
		const paragraph = cell3.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('deleteTableColumn');

		expect(editor.getData()).toBe('<table><tr><td><p>1</p></td></tr></table><p></p>');
		expect([...table.getChildren()].every(child => (child as model.Element).childCount > 0)).toBe(true);
		await editor.destroy();
	});
});
