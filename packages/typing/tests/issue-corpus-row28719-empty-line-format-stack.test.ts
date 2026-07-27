// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Bold } from '@editor-clone/basic-styles';
import { FontColorEditing, FontBackgroundColorEditing } from '@editor-clone/font';
import { Enter } from '@editor-clone/enter';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 28719 / tinymce#7075', () => {
	it('keeps color and background color when adding bold on a new empty line', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><span style="color:#ff0000;background-color:#ffff00">styled</span></p>' },
			[Paragraph, FontColorEditing, FontBackgroundColorEditing, Bold, Enter, Typing],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true }));
		editor.execute('bold');
		editor.editing.view.fire('beforeinput', new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true, bubbles: true }));
		expect(editor.getData()).toContain('color: #ff0000');
		expect(editor.getData()).toContain('background-color: #ffff00');
		expect(editor.getData()).toContain('<strong>x</strong>');
		await editor.destroy();
	});
});
