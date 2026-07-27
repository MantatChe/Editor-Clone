// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Table } from '../../table/src/index.js';
import {
	BoldEditing,
	HighlightEditing,
	ParagraphEditing,
	RemoveFormatEditing,
	TestEditor,
} from './_helpers.js';

describe('reverse row 27878 / tinymce#5408', () => {
	it('removes multiple inline formats from a selected table-cell range', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			Table,
			BoldEditing,
			HighlightEditing,
			RemoveFormatEditing,
		]);

		editor.setData(
			'<table><tr>' +
				'<td><p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d"><strong>A</strong></mark></p></td>' +
				'<td><p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d"><strong>B</strong></mark></p></td>' +
				'</tr></table>',
		);
		editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 0, toColumn: 1 });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.commands.get('removeFormat')?.isEnabled).toBe(true);
		editor.execute('removeFormat');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
		await editor.destroy();
	});
});
