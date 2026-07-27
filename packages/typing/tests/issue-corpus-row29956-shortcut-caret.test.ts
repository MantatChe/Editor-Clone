// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing } from '../../basic-styles/src/index.js';
import { insertTextAtSelection } from '../src/insertutils.js';
import { Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 29956 / tinymce#10413 shortcut caret position', () => {
	it('keeps typing at the end after toggling bold with the keyboard shortcut', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, BoldEditing, Typing]);
		editor.setData('<p>text </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		expect(editor.keystrokes.press(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true }))).toBe(true);
		editor.model.change(writer => insertTextAtSelection(writer, editor.model.selection, 'next'));

		expect(editor.getData()).toBe('<p>text <strong>next</strong></p>');
		await editor.destroy();
	});
});
