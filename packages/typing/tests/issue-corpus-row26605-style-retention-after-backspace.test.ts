// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ColorEditing } from '../../color/src/index.js';
import { StrikethroughEditing } from '../../basic-styles/src/index.js';
import { Paragraph, TypingTestEditor, mountViewObservers } from './_helpers.js';
import { Typing } from '../src/index.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus row 26605 / tinymce#4005', () => {
	it('retains color and strikethrough typing attributes after deleting the last character', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p></p>' },
			[Paragraph, Typing, ColorEditing, StrikethroughEditing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
			editor.execute('fontColor', { value: '#ff0000' });
			editor.execute('strikethrough');

			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'y' });

			const text = paragraph.getChild(0)!;
			expect(text.getAttribute('fontColor')).toBe('#ff0000');
			expect(text.hasAttribute('strikethrough')).toBe(true);
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
