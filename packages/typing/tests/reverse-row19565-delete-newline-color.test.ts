// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontColorEditing } from '../../color/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, Typing, TypingTestEditor } from './_helpers.js';

describe('reverse row 19565 / quill#40 delete newline formatting', () => {
	it('keeps the second line color when deleting the paragraph boundary', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData:
					'<p>ab<span style="color: #ff0000">cd</span></p><p>ab<span style="color: #ff0000">cd</span></p>',
			},
			[Paragraph, FontColorEditing, Typing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const secondParagraph = editor.model.getRoot('main')?.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(secondParagraph, 0)));

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe(
			'<p>ab<span style="color: #ff0000">cd</span>ab<span style="color: #ff0000">cd</span></p>',
		);
		destroy();
		document.body.removeChild(domRoot);
		await editor.destroy();
	});
});
