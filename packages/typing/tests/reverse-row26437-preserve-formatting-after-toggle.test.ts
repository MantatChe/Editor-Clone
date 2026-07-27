// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '../src/insertutils.js';
import { Paragraph, Typing, TypingTestEditor } from './_helpers.js';
import { BoldEditing, ItalicEditing } from '../../basic-styles/src/index.js';
import { FontSizeEditing } from '../../font/src/index.js';

function textByData(block: model.Element, data: string): model.Text {
	const text = [...block.getChildren()].find((child): child is model.Text => child instanceof model.Text && child.data === data);
	if (!text) throw new Error(`Missing text node: ${data}`);
	return text;
}

describe('reverse row 26437 / tinymce#3806 toggle italic at end', () => {
	it('keeps bold and font size when typing after toggling italic off at the end of a styled run', async () => {
		const editor = await TypingTestEditor.create({}, [
			Paragraph,
			Typing,
			FontSizeEditing,
			BoldEditing,
			ItalicEditing,
		]);
		editor.setData('<p><span style="font-size: 20px"><strong><em>Text</em></strong></span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute('italic');
		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'x', undefined, { plainInsert: true });
		});

		const inserted = textByData(paragraph, 'x');
		expect(inserted.getAttribute('italic')).toBe(false);
		expect(inserted.getAttribute('bold')).toBe(true);
		expect(inserted.getAttribute('fontSize')).toBe('20px');
		await editor.destroy();
	});
});
