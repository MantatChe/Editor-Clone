// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ImageEditing } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Quill issue row 21811 / quill#2692', () => {
	it('removes a selected image with the keyboard delete action', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<figure class="image"><img src="/delete.png" alt="delete"></figure><p>After</p>' },
			[Paragraph, ImageEditing, Typing],
		);
		const image = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			expect(editor.getData()).toBe('<p>After</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
