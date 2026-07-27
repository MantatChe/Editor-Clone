// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Undo } from '../src/index.js';
import { Paragraph, Typing, TypingTestEditor, mountViewObservers } from '../../typing/tests/_helpers.js';
import { dispatchInputEvent } from '../../typing/tests/inputevent-helper.js';

describe('issue corpus row 22511 / quill#3526', () => {
	it('keeps the caret at the document end after undoing a net-zero edit', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>abc</p>' },
			[Paragraph, Typing, Undo],
		);
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		try {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

			expect(editor.getData()).toBe('<p>abc</p>');
			editor.execute('undo');

			const restoredParagraph = editor.model.getRoot('main')!.getChild(0)!;
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(restoredParagraph.maxOffset);
		} finally {
			destroy();
			domRoot.remove();
			await editor.destroy();
		}
	});
});
