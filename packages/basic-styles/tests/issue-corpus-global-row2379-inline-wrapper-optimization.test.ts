// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	BoldEditing,
	ItalicEditing,
	ParagraphEditing,
	TestEditor,
} from './_helpers.js';

describe('global row 2379 / reference-editor#3837 inline wrapper optimization', () => {
	it('keeps one outer emphasis wrapper when bold is applied to one inner word', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing]);
		editor.setData('<p>This is an editor instance.</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 27)));
		});
		editor.execute('italic');

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 11), writer.createPositionAt(paragraph, 17)));
		});
		editor.execute('bold');

		expect(editor.getData()).toBe('<p><em>This is an <strong>editor</strong> instance.</em></p>');
		await editor.destroy();
	});
});
