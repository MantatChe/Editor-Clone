// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ItalicEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('issue corpus row 29187 / tinymce#8298 independent bold and italic toggles', () => {
	it('removing bold from a bold+italic selection preserves italic', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing]);
		editor.setData('<p><strong><em>text</em></strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('bold');

		expect(editor.getData()).toBe('<p><em>text</em></p>');
		const remaining = paragraph.getChild(0) as model.Text;
		expect(remaining.hasAttribute('italic')).toBe(true);
		expect(remaining.hasAttribute('bold')).toBe(false);
		await editor.destroy();
	});
});
