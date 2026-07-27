// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import FontSizeEditing from '../../font/src/fontsizeediting.js';
import { Enter, enterBlock } from '../../enter/src/index.js';
import { insertTextAtSelection } from '../../typing/src/index.js';
import { HeadingEditing, TestEditor } from './_helpers.js';

function insertText(editor: TestEditor, text: string): void {
	editor.model.change(writer => {
		insertTextAtSelection(writer, editor.model.selection, text, undefined, { plainInsert: true });
	});
}

describe('global row 29654 / tinymce#9479 heading after font size', () => {
	it('clears inherited font size when a newly typed line is converted to a heading', async () => {
		const editor = await TestEditor.create(
			{
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
					],
				},
			},
			[HeadingEditing, FontSizeEditing, Enter],
		);

		editor.setData('<p><span style="font-size: 36pt">Paragraph text</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		enterBlock(editor);
		insertText(editor, 'Heading text');

		const headingLine = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(headingLine, 'end')));
		editor.execute('heading', { value: 'heading1' });

		expect(editor.getData()).toBe(
			'<p><span style="font-size: 36pt">Paragraph text</span></p><h1>Heading text</h1>',
		);
		expect(editor.model.selection.getAttribute('fontSize')).toBeUndefined();

		await editor.destroy();
	});
});
