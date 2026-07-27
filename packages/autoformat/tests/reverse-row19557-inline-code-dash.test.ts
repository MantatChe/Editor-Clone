// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { BoldEditing, CodeEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { AutoformatEditing } from '../src/index.js';
import { flushAutoformat, TestEditor } from './_helpers.js';

describe('reverse row 19557 / reference-editor#19557', () => {
	it('does not autoformat two dashes inside inline code', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			CodeEditing,
			AutoformatEditing,
		]);
		editor.setData('<p><code>code</code></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as import('@editor-clone/engine').model.Element;

		editor.model.change(
			writer => {
				writer.insertText('-- ', { code: true }, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: ' ' },
		);
		await flushAutoformat();

		expect(editor.getData()).toBe('<p><code>code-- </code></p>');
		const text = paragraph.getChild(0) as import('@editor-clone/engine').model.Text;
		expect(text.getAttribute('code')).toBe(true);
		await editor.destroy();
	});
});
