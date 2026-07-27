// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter } from '@editor-clone/enter';
import { Image } from '@editor-clone/image';
import { Table } from '@editor-clone/table';
import { Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 28600 / tinymce#6830', () => {
	it('creates an empty paragraph before a table-cell image instead of duplicating it', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData: '<table><tr><td><figure class="image"><img src="data:image/png;base64,AA==" alt="picture"></figure></td></tr></table>',
			},
			[Paragraph, Table, Image, Enter, Typing],
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const cell = (table.getChild(0) as model.Element).getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(cell, 0)));
		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
		const data = editor.getData();
		expect(data.match(/data:image\/png/g)?.length).toBe(1);
		expect(data).toContain('<p></p>');
		await editor.destroy();
	});
});
