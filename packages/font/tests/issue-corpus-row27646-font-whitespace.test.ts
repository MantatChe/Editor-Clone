// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyEditing, Paragraph, TestEditor } from './_helpers.js';

describe('issue corpus row 27646 / tinymce#5154', () => {
	it('applies the selected font to whitespace-only text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FontFamilyEditing]);
		try {
			editor.setData('<p>   </p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 3)),
				);
			});
			editor.execute('fontFamily', { value: 'Monospace' });

			expect(editor.getData()).toBe('<p><span style="font-family: Monospace">   </span></p>');
		} finally {
			await editor.destroy();
		}
	});
});
