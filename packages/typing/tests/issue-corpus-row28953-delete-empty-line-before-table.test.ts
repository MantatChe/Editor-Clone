// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import TableEditing from '../../table/src/tableediting.js';
import { Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 28953 / tinymce#7723', () => {
	it('deletes an empty line above a table with Delete', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, TableEditing, Typing]);
		editor.setData('<p></p><table><tr><td><p>Cell</p></td></tr></table>');
		const root = editor.model.getRoot('main')!;
		const empty = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(empty, 0)));
		editor.editing.view.fire('beforeinput', new InputEvent('beforeinput', { inputType: 'deleteContentForward', cancelable: true, bubbles: true }));
		expect(editor.getData()).toBe('<table><tr><td><p>Cell</p></td></tr></table>');
		await editor.destroy();
	});
});
