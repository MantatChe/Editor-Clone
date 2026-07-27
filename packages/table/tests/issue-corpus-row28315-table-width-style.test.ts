// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_CELL } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28315 / tinymce#6355', () => {
	it('updates a table width when the table already has an inline width style', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table style="width:100%"><tr><td><p>Cell</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = (table.getChild(0) as model.Element).getChild(0) as model.Element;
		expect(cell.name).toBe(TABLE_CELL);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(cell, 0)));
		editor.execute('tableProperties', { width: '50%' });
		expect(editor.getData()).toContain('style="width:50%"');
		await editor.destroy();
	});
});
