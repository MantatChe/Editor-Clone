// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Quill issue row 21632 / quill#2498', () => {
	it('replaces a selection spanning multiple formatted runs without corrupting the paragraph', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><strong>Project Status</strong>: <em>Green</em> / <strong>Yellow</strong> / <em>Red</em></p>' },
			[Paragraph, BoldEditing, ItalicEditing, Typing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(writer.createPositionAt(paragraph, 16), writer.createPositionAt(paragraph, paragraph.maxOffset)),
				);
			});
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'ok!' });

			expect(editor.getData()).toBe('<p><strong>Project Status</strong>: ok!</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
