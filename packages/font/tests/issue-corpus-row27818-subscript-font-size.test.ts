// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { SubscriptEditing } from '../../basic-styles/src/index.js';
import { FontSizeEditing, Paragraph, TestEditor } from './_helpers.js';

describe('issue corpus row 27818 / tinymce#5339', () => {
	it('preserves font size when subscript is applied to the same selection', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FontSizeEditing, SubscriptEditing]);
		try {
			editor.setData('<p>sample</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
			editor.execute('fontSize', { value: '20px' });
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
			editor.execute('subscript');

			expect(editor.getData()).toBe('<p><sub><span style="font-size: 20px">sample</span></sub></p>');
		} finally {
			await editor.destroy();
		}
	});
});
