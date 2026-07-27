// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph, TypingTestEditor, mountViewObservers } from './_helpers.js';
import { Typing } from '../src/index.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus row 23342 / quill#4779', () => {
	it('keeps the caret at the end while typing after an ampersand', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Typing]);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
			for (const character of ['&', 'a', 'x']) {
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: character });
				expect(editor.model.selection.getFirstPosition()?.offset).toBe(paragraph.maxOffset);
			}

			expect(editor.getData()).toBe('<p>&amp;ax</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
