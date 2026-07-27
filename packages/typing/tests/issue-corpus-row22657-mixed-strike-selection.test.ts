// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { StrikethroughEditing } from '../../basic-styles/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus row 22657 / quill#3711', () => {
	it('replaces a mixed strikethrough selection with the typed character', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>plain<s>struck</s>tail</p>' },
			[Paragraph, StrikethroughEditing, Typing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, paragraph.maxOffset))));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'X' });

			expect(editor.getData()).toBe('<p>X</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
