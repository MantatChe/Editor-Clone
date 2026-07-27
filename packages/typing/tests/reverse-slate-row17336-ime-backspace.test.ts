// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TypingTestEditor, mountViewObservers } from './_helpers.js';
import { dispatchCompositionEvent, dispatchInputEvent } from './inputevent-helper.js';

describe('Slate issue replay: row 17336 / slate#1708', () => {
	it('deletes a composed character immediately after composition ends', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

			dispatchCompositionEvent(domRoot, 'compositionstart');
			dispatchCompositionEvent(domRoot, 'compositionupdate', 'に');
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertCompositionText', data: 'に' });
			dispatchCompositionEvent(domRoot, 'compositionend', 'に');
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'に' });

			expect(editor.getData()).toBe('<p>に</p>');
			expect(() =>
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' }),
			).not.toThrow();
			expect(editor.getData()).toBe('<p></p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
