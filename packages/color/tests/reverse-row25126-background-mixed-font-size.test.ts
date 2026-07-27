// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontSizeEditing } from '@editor-clone/font';
import { ColorEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('row 25126 / tinymce#2349 mixed font-size background color', () => {
	it('keeps a background-color style on every differently sized text run selected together', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontSizeEditing, ColorEditing]);
		editor.setData('<p><span style="font-size: 12px">small</span><span style="font-size: 36px">large</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});
		editor.execute('fontBackgroundColor', { value: '#ffff00' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe(
			'<p><span style="font-size: 12px; background-color: #ffff00">small</span><span style="font-size: 36px; background-color: #ffff00">large</span></p>',
		);
		await editor.destroy();
	});
});
