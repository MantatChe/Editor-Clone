// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_CELL_WIDTH } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 27893 / tinymce#5439', () => {
	it('applies Cell Properties width to every cell in the edited column', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td><p>A1</p></td><td><p>B1</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstRow = table.getChild(0) as model.Element;
		const secondRow = table.getChild(1) as model.Element;
		const firstColumnTop = firstRow.getChild(0) as model.Element;
		const firstColumnBottom = secondRow.getChild(0) as model.Element;
		const secondColumnTop = firstRow.getChild(1) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstColumnTop, 0)));
		editor.execute('cellProperties', { width: '80px' });

		expect(firstColumnTop.getAttribute(TABLE_CELL_WIDTH)).toBe('80px');
		expect(firstColumnBottom.getAttribute(TABLE_CELL_WIDTH)).toBe('80px');
		expect(secondColumnTop.getAttribute(TABLE_CELL_WIDTH)).toBeUndefined();
		expect(editor.getData()).toContain('<td style="width:80px"><p>A1</p></td>');
		expect(editor.getData()).toContain('<td style="width:80px"><p>A2</p></td>');
		await editor.destroy();
	});
});
