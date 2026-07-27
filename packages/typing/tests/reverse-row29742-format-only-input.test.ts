// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing } from '../../basic-styles/src/index.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('row 29742 / tinymce#9705: format-only input mode', () => {
	it('blocks direct text entry while keeping selection formatting commands active', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData: '<p>text</p>',
				typing: { inputMode: 'formatOnly' },
			},
			[Paragraph, Typing, BoldEditing],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			);
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'blocked' });
		expect(editor.getData()).toBe('<p>text</p>');

		editor.execute('bold');
		expect(editor.getData()).toBe('<p><strong>text</strong></p>');
		expect(editor.isReadOnly).toBe(false);

		mounted.destroy();
		domRoot.remove();
		await editor.destroy();
	});
});
