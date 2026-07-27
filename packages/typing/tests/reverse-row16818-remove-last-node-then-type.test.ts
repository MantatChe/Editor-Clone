// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus row 16818 / slate#739', () => {
	it('keeps the editor usable after removing its last block and typing', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>content</p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => {
				writer.remove(root.getChild(0)!);
				writer.setSelection(writer.createPositionAt(root, 0));
			});

			expect(() => dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'typed' })).not.toThrow();
			expect(editor.getData()).toBe('<p>typed</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
