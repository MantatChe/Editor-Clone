// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Quill issue row 21745 / quill#2618', () => {
	it('replaces select-all content with the typed character and remains editable', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Hello World</p>' }, [Paragraph, Typing]);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'X' });
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'Y' });
			expect(editor.getData()).toBe('<p>XY</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
