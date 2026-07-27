// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 26130 / tinymce#3465 selected text anchor', () => {
	it('inserting a bookmark at a non-collapsed text selection preserves the selected text', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Alpha selected omega</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(paragraph, 6),
					writer.createPositionAt(paragraph, 14),
				),
			);
		});

		editor.execute('bookmark', { id: 'selected-anchor' });

		expect(editor.getData()).toBe('<p>Alpha <a id="selected-anchor" class="ck-bookmark"></a>selected omega</p>');
		await editor.destroy();
	});
});
