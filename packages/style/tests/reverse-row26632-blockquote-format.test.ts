// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { BlockQuote } from '../../block-quote/src/index.js';
import { HTML_CLASSES_ATTRIBUTE, Style } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse worker row 26632 / tinymce#4033 blockquote format', () => {
	it('applies a configured blockquote style to the blockquote element itself', async () => {
		const editor = await TestEditor.create(
			{
				style: {
					definitions: [{ name: 'quote-class', element: 'blockquote', classes: 'some-class' }],
				},
			},
			[Paragraph, BlockQuote, Style],
		);
		try {
			editor.setData('<blockquote><p>Quoted</p></blockquote>');
			const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createRangeOn(quote)));

			editor.execute('style', { value: 'quote-class' });

			expect(quote.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('some-class');
			expect(editor.getData()).toBe('<blockquote class="some-class"><p>Quoted</p></blockquote>');
			expect(editor.getData()).not.toContain('<blockquote><p class="some-class"');
		} finally {
			await editor.destroy();
		}
	});
});
