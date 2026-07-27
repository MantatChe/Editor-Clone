// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Quill issue row 21708 / quill#2577', () => {
	it('deletes the character immediately before the caret in a repeated-letter run', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>aaaaaa</p>' }, [Paragraph, Typing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 3)));
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			expect(editor.getData()).toBe('<p>aaaaa</p>');
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
