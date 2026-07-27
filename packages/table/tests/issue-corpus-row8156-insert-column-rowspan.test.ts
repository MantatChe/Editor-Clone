// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 8156 / reference-editor#6756', () => {
	it('repeats a selected row-spanned cell when inserting an adjacent column', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<table><tr><td rowspan="2"><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td></tr></table>',
		);

		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 0 });
		editor.execute('insertTableColumnRight');

		expect(editor.getData()).toBe(
			'<table><tr><td rowspan="2"><p>A</p></td><td rowspan="2"><p></p></td><td><p>B</p></td></tr><tr><td><p>C</p></td></tr></table><p></p>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect((table.getChild(1) as model.Element).childCount).toBe(1);
		await editor.destroy();
	});
});
