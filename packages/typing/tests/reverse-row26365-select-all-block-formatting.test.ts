// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '../src/insertutils.js';
import { Paragraph, Typing, TypingTestEditor } from './_helpers.js';
import { FontFamilyEditing, FontSizeEditing } from '../../font/src/index.js';

describe('reverse row 26365 / tinymce#3726 select-all typing with forced block formatting', () => {
	it('keeps forced block font family and size when replacing all text in the block', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, Typing, FontFamilyEditing, FontSizeEditing]);
		editor.setData('<p>Old text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setAttribute('fontFamily', 'Open Sans', paragraph);
			writer.setAttribute('fontSize', '32px', paragraph);
			writer.setSelection(writer.createRangeIn(paragraph));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'New text', undefined, { plainInsert: true });
		});

		const replacement = paragraph.getChild(0) as model.Text;
		expect(replacement.data).toBe('New text');
		expect(replacement.getAttribute('fontFamily')).toBe('Open Sans');
		expect(replacement.getAttribute('fontSize')).toBe('32px');
		const data = editor.getData();
		expect(data).toContain('New text');
		expect(data).toContain('font-family: Open Sans');
		expect(data).toContain('font-size: 32px');
		expect(data).not.toContain('Old text');
		await editor.destroy();
	});

	it('keeps forced block formatting when the whole editor content is selected', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, Typing, FontFamilyEditing, FontSizeEditing]);
		editor.setData('<p>Old text</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setAttribute('fontFamily', 'Open Sans', paragraph);
			writer.setAttribute('fontSize', '32px', paragraph);
			writer.setSelection(writer.createRangeIn(root));
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, 'New text', undefined, { plainInsert: true });
		});

		const replacementBlock = root.getChild(0) as model.Element;
		const replacement = replacementBlock.getChild(0) as model.Text;
		expect(replacement.data).toBe('New text');
		expect(replacement.getAttribute('fontFamily')).toBe('Open Sans');
		expect(replacement.getAttribute('fontSize')).toBe('32px');
		const data = editor.getData();
		expect(data).toContain('New text');
		expect(data).toContain('font-family: Open Sans');
		expect(data).toContain('font-size: 32px');
		expect(data).not.toContain('Old text');
		await editor.destroy();
	});
});
