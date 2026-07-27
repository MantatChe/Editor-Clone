// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '../../typing/src/insertutils.js';
import { Undo, UndoTestEditor, Paragraph } from './_helpers.js';

describe('issue corpus row 29983 / tinymce#10498 undo restores selection', () => {
	it('restores the caret to the former insertion location after undo', async () => {
		const editor = await UndoTestEditor.create({ initialData: '<p>before after</p>' }, [Paragraph, Undo]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 7)));
		editor.model.change(writer => insertTextAtSelection(writer, editor.model.selection, 'inserted '));
		expect(editor.getData()).toBe('<p>before inserted after</p>');

		editor.execute('undo');

		expect(editor.getData()).toBe('<p>before after</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(7);
		await editor.destroy();
	});
});
