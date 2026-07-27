// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import TableEditing from '../../table/src/tableediting.js';
import { TypingTestEditor, Paragraph, Typing } from './_helpers.js';

describe('reverse row 26821 / tinymce#4247 delete empty paragraph after table', () => {
	it('Delete at the start of an empty paragraph after a table removes that paragraph', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, TableEditing, Typing]);
		editor.setData('<table><tr><td><p>test</p></td></tr></table><p></p>');
		const root = editor.model.getRoot('main')!;
		const emptyParagraph = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(emptyParagraph, 0));
		});

		const event = new InputEvent('beforeinput', {
			inputType: 'deleteContentForward',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<table><tr><td><p>test</p></td></tr></table>');
		expect(root.childCount).toBe(1);
		await editor.destroy();
	});
});
