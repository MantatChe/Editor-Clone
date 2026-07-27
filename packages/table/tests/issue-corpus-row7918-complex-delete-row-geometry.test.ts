// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7918 / reference-editor#6502', () => {
	it('preserves complex table geometry when deleting a row under a rowspan', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td rowspan="2"><p>A</p></td><td colspan="2"><p>B</p></td></tr>' +
			'<tr><td><p>C</p></td><td><p>D</p></td></tr>' +
			'<tr><td><p>E</p></td><td><p>F</p></td><td><p>G</p></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(1) as model.Element;
		const targetCell = row.getChild(0) as model.Element;
		const paragraph = targetCell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('deleteTableRow');

		expect(editor.getData()).toBe(
			'<table><tr><td><p>A</p></td><td colspan="2"><p>B</p></td></tr><tr><td><p>E</p></td><td><p>F</p></td><td><p>G</p></td></tr></table><p></p>',
		);
		expect([...table.getChildren()].every(child => (child as model.Element).childCount > 0)).toBe(true);
		await editor.destroy();
	});
});
