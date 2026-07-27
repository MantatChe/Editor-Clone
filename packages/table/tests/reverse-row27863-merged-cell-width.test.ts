// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TABLE_CELL_WIDTH } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 27863 / tinymce#5389', () => {
	it('sums horizontal cell widths when merging adjacent same-row cells', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr>' +
				'<td style="width:25%"><p>A</p></td><td style="width:25%"><p>B</p></td>' +
				'<td style="width:25%"><p>C</p></td><td style="width:25%"><p>D</p></td>' +
				'</tr><tr>' +
				'<td style="width:25%"><p>E</p></td><td style="width:25%"><p>F</p></td>' +
				'<td style="width:25%"><p>G</p></td><td style="width:25%"><p>H</p></td>' +
				'</tr></table>',
		);

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		editor.execute('mergeTableCells');

		const row = table.getChild(0) as model.Element;
		const merged = row.getChild(0) as model.Element;
		expect(merged.getAttribute(TABLE_CELL_WIDTH)).toBe('50%');
		expect(editor.getData()).toContain('<td colspan="2" style="width:50%">');
		await editor.destroy();
	});
});
