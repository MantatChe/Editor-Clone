// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Typing, TypingTestEditor, Paragraph, mountViewObservers } from './_helpers.js';

describe('issue corpus global row 3638 / reference-editor#501', () => {
	it('deletes the whole preceding word for Option+Backspace input', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>foo bar</p>' }, [Paragraph, Typing]);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		const event = new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true });
		Object.defineProperty(event, 'metaKey', { configurable: true, value: true });
		domRoot.dispatchEvent(event);

		expect(editor.getData()).toBe('<p>foo </p>');
		destroy();
		await editor.destroy();
	});
});
