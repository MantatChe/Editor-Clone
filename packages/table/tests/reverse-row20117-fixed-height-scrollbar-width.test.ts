// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 20117 / reference-editor#20117', () => {
	it('keeps the configured percentage table width when a column is resized', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table]);
		editor.setData('<table style="width:80%"><tr><td>A</td><td>B</td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(cell, 0)));

		editor.execute('resizeTableColumn', { column: 0, width: '120px' });

		expect(editor.getData()).toContain('style="width:80%"');
		await editor.destroy();
	});
});
