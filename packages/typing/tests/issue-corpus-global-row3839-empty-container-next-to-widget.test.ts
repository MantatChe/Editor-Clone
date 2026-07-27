// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BlockQuote } from '@editor-clone/block-quote';
import { Image } from '@editor-clone/image';
import { model } from '@editor-clone/engine';
import { Typing, TypingTestEditor, Paragraph, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus global row 3839 / reference-editor#4581', () => {
	it('removes an empty container adjacent to a widget on Backspace', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<figure class="image"><img src="/image.png" alt=""></figure><blockquote><p></p></blockquote>' },
			[Paragraph, Image, BlockQuote, Typing],
		);
		const root = editor.model.getRoot('main')!;
		const quote = root.getChild(1) as model.Element;
		const paragraph = quote.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe('<figure class="image"><img src="/image.png" alt=""></figure>');
		expect(root.childCount).toBe(1);
		expect(editor.model.selection.getSelectedElement()?.name).toBe('image');
		destroy();
		domRoot.remove();
		await editor.destroy();
	});
});
