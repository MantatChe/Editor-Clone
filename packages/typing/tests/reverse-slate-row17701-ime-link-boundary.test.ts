// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { LinkEditing } from '../../link/src/index.js';
import { dispatchCompositionEvent, dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('Slate issue replay: row 17701 / slate#2358', () => {
	it('commits IME text immediately before a link without breaking the link boundary', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>before<a href="/docs">link</a></p>' }, [
			Paragraph,
			Typing,
			LinkEditing,
		]);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 6)));

			expect(() => {
				dispatchCompositionEvent(domRoot, 'compositionstart');
				dispatchCompositionEvent(domRoot, 'compositionupdate', '文');
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertCompositionText', data: '文' });
				dispatchCompositionEvent(domRoot, 'compositionend', '文');
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '文' });
			}).not.toThrow();
			expect(editor.getData()).toBe('<p>before文<a href="/docs">link</a></p>');
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
