// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { Indent } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 30011 / tinymce#10698 nonbreaking tab deletion', () => {
	it('inserts semantic nbsp indentation without a noneditable wrapper and deletes a covering selection', async () => {
		const editor = await TestEditor.create(
			{
				indent: {
					indentOnTab: true,
					tabSpaces: 4,
					tabCharacter: 'nbsp',
				},
			},
			[Paragraph, Typing, Indent],
		);
		try {
			editor.setData('<p></p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

			const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
			expect(editor.keystrokes.press(tab)).toBe(true);
			editor.model.change(writer => {
				writer.insertText('Content', editor.model.selection.getFirstPosition()!);
				writer.setSelection(writer.createRangeIn(paragraph));
			});

			expect(editor.getData()).toBe('<p>&nbsp;&nbsp;&nbsp;&nbsp;Content</p>');
			expect(editor.getData()).not.toContain('contenteditable="false"');

			const backspace = new InputEvent('beforeinput', {
				inputType: 'deleteContentBackward',
				bubbles: true,
				cancelable: true,
			});
			editor.editing.view.fire('beforeinput', backspace);

			expect(backspace.defaultPrevented).toBe(true);
			expect(editor.getData()).toBe('<p></p>');
			expect(editor.model.selection.getFirstPosition().offset).toBe(0);
		} finally {
			await editor.destroy();
		}
	});
});
