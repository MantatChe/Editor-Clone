// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Typing, TypingTestEditor, Paragraph, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus row 28001 / tinymce#5679', () => {
	it('deletes the character after an inline non-editable object with Backspace', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData: '<p><span contenteditable="false" data-token="one">ONE</span>x</p>',
				generalHtmlSupport: { allow: [{ name: 'span', attributes: true, classes: true, styles: true }] },
			},
			[Paragraph, GeneralHtmlSupport, Typing],
		);
		const domRoot = document.createElement('div');
		document.body.append(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset)));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

			expect(editor.getData()).toContain('data-token="one"');
			expect(editor.getData()).not.toContain('>x</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
