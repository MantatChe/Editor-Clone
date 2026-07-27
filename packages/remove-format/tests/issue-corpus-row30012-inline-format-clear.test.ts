// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '../../paragraph/src/index.js';
import { BoldEditing, ItalicEditing } from '../../basic-styles/src/index.js';
import { RemoveFormatEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 30012 / tinymce#10706 clear inline formatting', () => {
	it('removes all inline formatting from the selected run', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing, RemoveFormatEditing]);
		editor.setData('<p><strong><em>formatted</em></strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('removeFormat');

		expect(editor.getData()).toBe('<p>formatted</p>');
		await editor.destroy();
	});
});
