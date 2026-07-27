// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TypingTestEditor, Typing, Paragraph, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus global row 7301 / reference-editor#5839', () => {
	it('inserts text at both boundaries when the editable DOM root is inline', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>middle</p>' }, [Paragraph, Typing]);
		const domRoot = document.createElement('span');
		domRoot.style.display = 'inline';
		document.body.append(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'A' });
			expect(editor.getData()).toBe('<p>Amiddle</p>');

			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset)));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'B' });
			expect(editor.getData()).toBe('<p>AmiddleB</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
