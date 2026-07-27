// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontColorEditing } from '../../color/src/index.js';
import { TypingTestEditor, Paragraph, Typing, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('reverse row 27047 / tinymce#4493', () => {
	let domRoot: HTMLDivElement;

	afterEach(() => {
		if (domRoot?.parentNode) domRoot.parentNode.removeChild(domRoot);
	});

	it('keeps the deleted formatted run as the pending typing style when the whole run is removed by Backspace', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><span style="color: #ff0000">xxx</span></p>' },
			[Paragraph, FontColorEditing, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		for (let index = 0; index < 3; index++) {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
		}
		for (const char of 'red') {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: char });
		}

		expect(editor.getData()).toBe('<p><span style="color: #ff0000">red</span></p>');
		const text = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0) as model.Text;
		expect(text.getAttribute('fontColor')).toBe('#ff0000');
		destroy();
		await editor.destroy();
	});
});
