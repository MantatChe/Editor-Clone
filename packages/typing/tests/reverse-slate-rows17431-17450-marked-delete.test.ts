// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '../../basic-styles/src/index.js';
import { model } from '@editor-clone/engine';
import { TypingTestEditor, mountViewObservers, Paragraph, Typing } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Slate issue replay: rows 17431 and 17450', () => {
	it('row 17431 / slate#1916: deletes the first character before formatted text', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>abc</strong></p>' }, [
			Paragraph,
			BoldEditing,
			Typing,
		]);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 1)));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			expect(editor.getData()).toBe('<p><strong>bc</strong></p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});

	it('row 17450 / slate#1955: deletes a selected marked run without throwing', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>marked</strong> tail</p>' }, [
			Paragraph,
			BoldEditing,
			Typing,
		]);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer =>
				writer.setSelection(
					writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 6)),
				),
			);
			expect(() =>
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' }),
			).not.toThrow();
			expect(editor.getData()).toBe('<p> tail</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
