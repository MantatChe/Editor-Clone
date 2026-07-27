// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import BoldEditing from '../../basic-styles/src/bold/boldediting.js';
import Enter from '../../enter/src/enter.js';
import HardBreak from '../src/hardbreak.js';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16174 / reference-editor#19853', () => {
	it('keeps bold selection attributes after two consecutive Shift+Enter breaks', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p><strong>bold</strong></p>' },
			[Paragraph, BoldEditing, HardBreak, Enter],
		);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
			for (let i = 0; i < 2; i++) {
				editor.editing.view.fire(
					'keydown',
					new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }),
				);
			}

			editor.model.change(writer => {
				const position = editor.model.selection.getFirstPosition()!;
				writer.insertText('next', Object.fromEntries(editor.model.selection.getAttributes()), position.parent as model.Element, position.offset);
			});

			// Move to the blank line between the two breaks, the model equivalent of
			// moving the browser caret one visual line upward.
			editor.model.change(writer => {
				const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
				writer.setSelection(writer.createPositionAt(paragraph, 5));
			});
			expect(editor.model.selection.getAttribute('bold')).toBe(true);
			editor.model.change(writer => {
				const position = editor.model.selection.getFirstPosition()!;
				writer.insertText('above', Object.fromEntries(editor.model.selection.getAttributes()), position.parent as model.Element, position.offset);
			});
			expect(editor.getData()).toBe('<p><strong>bold<br>above<br>next</strong></p>');
		} finally {
			await editor.destroy();
		}
	});
});
