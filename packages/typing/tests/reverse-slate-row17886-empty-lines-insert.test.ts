// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('exact replay row 17886 / slate#2659', () => {
	it('inserts into the first selected empty paragraph instead of the preceding paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>before</p><p></p><p></p><p>after</p>' });
		const root = editor.model.getRoot('main')!;
		const firstEmpty = root.getChild(1) as model.Element;
		const secondEmpty = root.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(firstEmpty, 0), writer.createPositionAt(secondEmpty, 0)),
			);
		});
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'X' });
			expect(editor.getData()).toBe('<p>before</p><p>X</p><p>after</p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
