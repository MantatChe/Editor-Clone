// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing, ItalicEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { AutoformatEditing } from '../src/index.js';
import { flushAutoformat, TestEditor } from './_helpers.js';

describe('issue corpus row 8332 / reference-editor#7364', () => {
	it('does not add bold formatting across existing italic formatting', async () => {
		const editor = await TestEditor.create({}, [Paragraph, BoldEditing, ItalicEditing, AutoformatEditing]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('_italic and **bo_ld** ', { italic: true }, paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAutoformat();

		const text = [...paragraph.getChildren()].filter(child => child instanceof model.Text) as model.Text[];
		expect(text.some(node => node.getAttribute('bold') === true)).toBe(false);
		expect(editor.getData()).not.toContain('<strong>');
		await editor.destroy();
	});
});
