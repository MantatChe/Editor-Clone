// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Image } from '../../image/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, Typing, TypingTestEditor } from './_helpers.js';

describe('reverse Slate row 17297 / slate#1639', () => {
	it('deletes all content when the document starts with a void image block', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<figure class="image"><img src="/image.png" alt=""></figure><p>tail</p>' },
			[Paragraph, Image, Typing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe('<p></p>');
		destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});

	it('row 19316 / slate#5477: deleting the only void block leaves a writable paragraph', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<figure class="image"><img src="/image.png" alt=""></figure>' },
			[Paragraph, Image, Typing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });

		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toBe('<p>x</p>');
		destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});
});
