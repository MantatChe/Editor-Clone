// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_BORDER, TABLE_CELL_BORDER } from '../src/constants.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7645 / reference-editor#6227', () => {
	it('clears the previous border color when table and cell border style is set to none', async () => {
		const editor = await TestEditor.create();
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = table.getChild(0) as model.Element;
		const tableCell = cell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(tableCell)));

		editor.execute('tableProperties', { border: '1px solid #aa0000' });
		editor.execute('cellProperties', { border: '1px solid #aa0000' });
		editor.execute('tableProperties', { border: 'none' });
		editor.execute('cellProperties', { border: 'none' });

		expect(table.getAttribute(TABLE_BORDER)).toBe('none');
		expect(tableCell.getAttribute(TABLE_CELL_BORDER)).toBe('none');
		expect(editor.getData()).not.toContain('#aa0000');

		await editor.destroy();
	});
});
