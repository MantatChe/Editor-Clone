// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { flushAutoformat, TestEditor } from './_helpers.js';

describe('reverse row 26181 / tinymce#3524 punctuation inline autoformat', () => {
	it('formats a delimiter-wrapped word when sentence punctuation is typed after the closing marker', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(
			writer => {
				writer.insertText('*This* ', paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: ' ' },
		);
		await flushAutoformat();
		expect(editor.getData()).toBe('<p><em>This</em> </p>');

		const updatedParagraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(
			writer => {
				writer.insertText('will *work*.', updatedParagraph, 'end');
				writer.setSelection(writer.createPositionAt(updatedParagraph, updatedParagraph.maxOffset));
			},
			{ inputText: '.' },
		);
		await flushAutoformat();

		expect(editor.getData()).toBe('<p><em>This</em> will <em>work</em>.</p>');
		await editor.destroy();
	});
});
