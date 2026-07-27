// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Underline } from '@editor-clone/basic-styles';
import { FontColorEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29395 / tinymce#8872', () => {
	it('keeps underline inside the text color wrapper after recoloring', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FontColorEditing, Underline]);
		editor.setData('<p>text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('fontColor', { value: '#ff0000' });
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('underline');
		expect(editor.getData()).toBe('<p><span style="color: #ff0000"><u>text</u></span></p>');
		await editor.destroy();
	});
});
