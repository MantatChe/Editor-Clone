// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('issue corpus row 22320 / quill#3292', () => {
	it('applies a font family containing spaces and a numeric token', async () => {
		const family = 'Baloo 2';
		const editor = await TestEditor.create({}, [ParagraphEditing, FontFamilyEditing]);
		editor.setData('<p>sample</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		editor.execute('fontFamily', { value: family });

		expect(text.getAttribute('fontFamily')).toBe(family);
		expect(editor.getData()).toContain('font-family: Baloo 2');
		await editor.destroy();
	});
});
