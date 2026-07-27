// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { ParagraphEditing, TestEditor, UnderlineEditing } from './_helpers.js';

describe('reverse row 23846 / tinymce#1074 underline trailing spaces', () => {
	it('applies underline to the selected trailing whitespace after the word', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing]);
		editor.setData('<p>AAA&nbsp; BBB&nbsp; CCC</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 5), writer.createPositionAt(paragraph, 10)));
		});
		editor.execute('underline');
		await Promise.resolve();

		const underlinedText = [...paragraph.getChildren()]
			.filter((child): child is model.Text => child instanceof model.Text && child.getAttribute('underline') === true)
			.map(text => text.data)
			.join('');
		expect(underlinedText).toBe('BBB\u00a0 ');
		expect(editor.getData()).toContain('<u>BBB&nbsp; </u>');
		await editor.destroy();
	});
});
