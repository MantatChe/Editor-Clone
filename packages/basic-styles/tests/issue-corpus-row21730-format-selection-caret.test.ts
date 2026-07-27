// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing, ItalicEditing } from '../src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';

describe('Quill issue row 21730 / quill#2603', () => {
	it('formats the selected text without moving the selection to another offset', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello world</p>' }, [Paragraph, BoldEditing, ItalicEditing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer =>
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 11))),
		);
		editor.execute('bold');

		expect(editor.getData()).toBe('<p>hello <strong>world</strong></p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(11);
		expect(editor.model.selection.getLastPosition()?.offset).toBe(11);
		await editor.destroy();
	});
});
