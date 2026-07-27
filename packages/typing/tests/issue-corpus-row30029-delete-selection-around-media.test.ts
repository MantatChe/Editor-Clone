// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ImageEditing } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '../src/index.js';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('TinyMCE issue row 30029 / tinymce#10821', () => {
	it('deletes a selection spanning aligned media and following text', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData:
					'<figure class="image image-style-align-left"><img src="/video-poster.png" alt="media"></figure><p>typed text</p>',
			},
			[Paragraph, ImageEditing, Typing],
		);
		const root = editor.model.getRoot('main')!;
		const image = root.getChild(0)!;
		const paragraph = root.getChild(1)!;
		editor.model.change(writer =>
			writer.setSelection(writer.createRange(writer.createPositionBefore(image), writer.createPositionAt(paragraph, 'end'))),
		);

		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			expect(editor.getData()).toBe('<p></p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
