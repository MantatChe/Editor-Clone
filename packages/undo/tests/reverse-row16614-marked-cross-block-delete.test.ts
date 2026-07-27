// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Bold } from '@editor-clone/basic-styles';
import { TestEditor as BlockQuoteTestEditor, BlockQuote } from '../../block-quote/tests/_helpers.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo } from '../src/index.js';

describe('reverse row 16614 / slate#426', () => {
	it('undoes marked text deleted across a blockquote boundary', async () => {
		const editor = await BlockQuoteTestEditor.create(
			{ initialData: '<blockquote><p><strong>Quoted words</strong></p></blockquote><p><strong>After words</strong></p>' },
			[Paragraph, BlockQuote, Bold, Undo],
		);
		const root = editor.model.getRoot('main')!;
		const quote = root.getChild(0) as model.Element;
		const quotedParagraph = quote.getChild(0) as model.Element;
		const after = root.getChild(1) as model.Element;

		editor.model.change(writer => {
			writer.remove(
				writer.createRange(writer.createPositionAt(quotedParagraph, 3), writer.createPositionAt(after, 3)),
			);
		});
		const afterDelete = editor.getData();
		expect(() => editor.execute('undo')).not.toThrow();
		expect(editor.getData()).toBe(
			'<blockquote><p><strong>Quoted words</strong></p></blockquote><p><strong>After words</strong></p>',
		);
		expect(afterDelete).not.toBe(editor.getData());
		await editor.destroy();
	});
});
