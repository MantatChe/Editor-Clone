// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { FontSizeEditing } from '@editor-clone/font';
import { Enter } from '@editor-clone/enter';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 28788 / tinymce#7246', () => {
	it('keeps the pending font size after deleting one of multiple empty lines', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, FontSizeEditing, Enter, Typing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			writer.setSelectionAttribute('fontSize', '24px');
		});
		for (let i = 0; i < 2; i++) editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
		editor.editing.view.fire('beforeinput', new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true, bubbles: true }));
		editor.editing.view.fire('beforeinput', new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true, bubbles: true }));
		expect(editor.getData()).toContain('font-size: 24px');
		await editor.destroy();
	});
});
