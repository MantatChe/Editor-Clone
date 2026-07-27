// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	ParagraphEditing,
	StrikethroughEditing,
	TestEditor,
	UnderlineEditing,
} from '../../basic-styles/tests/_helpers.js';

describe('issue corpus row 29873 / tinymce#10065 remove underline and strike', () => {
	it('removes underline without losing independent strike formatting', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing, StrikethroughEditing]);
		editor.setData('<p><span style="text-decoration: line-through underline">text</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('underline');

		expect((paragraph.getChild(0) as model.Text).hasAttribute('underline')).toBe(false);
		expect((paragraph.getChild(0) as model.Text).hasAttribute('strikethrough')).toBe(true);
		await editor.destroy();
	});
});
