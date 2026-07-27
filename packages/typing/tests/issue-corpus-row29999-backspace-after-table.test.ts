// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import TableEditing from '../../table/src/tableediting.js';
import { TypingTestEditor, Paragraph, Typing } from './_helpers.js';

describe('issue corpus row 29999 / tinymce#10614 backspace after table', () => {
	it('removes the empty paragraph created after a table', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, TableEditing, Typing]);
		editor.setData('<table><tr><td><p>test</p></td></tr></table><p></p>');
		const root = editor.model.getRoot('main')!;
		const emptyParagraph = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(emptyParagraph, 0)));

		const event = new InputEvent('beforeinput', { inputType: 'deleteContentBackward', cancelable: true, bubbles: true });
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<table><tr><td><p>test</p></td></tr></table>');
		await editor.destroy();
	});
});
