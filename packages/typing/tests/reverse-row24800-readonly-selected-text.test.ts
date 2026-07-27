// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { dispatchInputEvent } from './inputevent-helper.js';
import { mountViewObservers, TypingTestEditor } from './_helpers.js';

function paragraphAt(editor: TypingTestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

describe('reverse row 24800 / tinymce#2023 read-only selected text replacement', () => {
	it('does not replace selected content when the editor is read-only', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Editable content stays</p>' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);
		const paragraph = paragraphAt(editor);

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 9), writer.createPositionAt(paragraph, 16)));
		});
		editor.isReadOnly = true;

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });

		expect(editor.getData()).toBe('<p>Editable content stays</p>');
		expect(editor.model.selection.isCollapsed).toBe(false);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(9);
		expect(editor.model.selection.getLastPosition()?.offset).toBe(16);

		mounted.destroy();
		domRoot.remove();
		await editor.destroy();
	});
});
