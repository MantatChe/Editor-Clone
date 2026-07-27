// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('Slate issue replay: row 17330 / slate#1696', () => {
	it('keeps an empty paragraph caret usable when it is rendered and typed into', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>before</p><p></p><p>after</p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const emptyParagraph = editor.model.getRoot('main')!.getChild(1)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(emptyParagraph, 0)));

			expect(() => {
				editor.editing.forceRender();
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'typed' });
			}).not.toThrow();
			expect(editor.getData()).toBe('<p>before</p><p>typed</p><p>after</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
