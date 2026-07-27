// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Slate issue replay: row 17674 / slate#2323', () => {
	it('replaces a select-all selection with typed text without throwing', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>old content</p><p>second block</p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

			expect(() =>
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'replacement' }),
			).not.toThrow();
			expect(editor.getData()).toBe('<p>replacement</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
