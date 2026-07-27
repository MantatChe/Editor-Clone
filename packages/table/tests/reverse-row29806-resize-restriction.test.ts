// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_COLUMN_WIDTHS, TABLE_WIDTH } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 29806 / tinymce#9857 table resize restriction', () => {
	it('clamps table and column resize widths to configured editor bounds', async () => {
		const editor = await TestEditor.create({
			table: {
				resizeRestrictions: {
					enabled: true,
					maxWidthPx: 480,
					maxWidthPercent: 100,
				},
			},
		});
		editor.setData('<table><tr><td><p>A</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('tableProperties', { width: '900px' });
		expect(table.getAttribute(TABLE_WIDTH)).toBe('480px');

		editor.execute('tableProperties', { width: '180%' });
		expect(table.getAttribute(TABLE_WIDTH)).toBe('100%');

		editor.execute('resizeTableColumn', { column: 0, width: '900px' });
		expect(table.getAttribute(TABLE_COLUMN_WIDTHS)).toEqual(['480px']);
		expect(editor.getData()).not.toContain('900px');
		await editor.destroy();
	});
});
