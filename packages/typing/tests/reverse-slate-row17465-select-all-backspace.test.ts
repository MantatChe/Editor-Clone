// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Slate issue replay: row 17465 / slate#1983', () => {
	it('deletes all selected content with Backspace and leaves a valid empty paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>first</p><p>second</p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

			expect(() =>
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' }),
			).not.toThrow();
			expect(editor.getData()).toBe('<p></p>');
			expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
