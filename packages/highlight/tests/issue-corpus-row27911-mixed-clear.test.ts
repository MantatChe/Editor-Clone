// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HighlightEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('issue corpus row 27911 / tinymce#5488', () => {
	it('clears highlight from a mixed highlighted and plain selection without throwing', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HighlightEditing]);
		try {
			editor.setData('<p><mark>hi</mark> there</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, 8)),
				);
			});

			expect(() => editor.execute('highlight', { value: null })).not.toThrow();
			expect(editor.getData()).toBe('<p><mark class="ck-highlight-marker-yellow" style="background-color: #fff59d">h</mark>i there</p>');
		} finally {
			await editor.destroy();
		}
	});
});
