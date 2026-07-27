// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { ParagraphEditing, StrikethroughEditing, TestEditor, UnderlineEditing } from './_helpers.js';

describe('reverse row 29873 / tinymce#10065 compound text-decoration', () => {
	it('removes underline while preserving line-through from a compound text-decoration style', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing, StrikethroughEditing]);
		editor.setData('<p><span style="text-decoration: line-through underline;">x</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		expect(text.hasAttribute('underline')).toBe(true);
		expect(text.hasAttribute('strikethrough')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><s>x</s></p>');
		await editor.destroy();
	});

	it('removes line-through while preserving underline from a compound text-decoration style', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, UnderlineEditing, StrikethroughEditing]);
		editor.setData('<p><span style="text-decoration: line-through underline;">x</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		expect(text.hasAttribute('underline')).toBe(true);
		expect(text.hasAttribute('strikethrough')).toBe(true);

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><u>x</u></p>');
		await editor.destroy();
	});
});
