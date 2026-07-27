// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter, enterBlock } from '@editor-clone/enter';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Quill issue row 21673 / quill#2541', () => {
	it('keeps the caret at the merge point after Enter, Backspace, and typing', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>test</strong></p>' }, [
			Paragraph,
			BoldEditing,
			Enter,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
		enterBlock(editor);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });

			expect(editor.getData()).toBe('<p><strong>texst</strong></p>');
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(3);
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
