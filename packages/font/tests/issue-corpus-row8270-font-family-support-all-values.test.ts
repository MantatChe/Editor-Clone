// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('issue corpus row 8270 / reference-editor#7285', () => {
	it('preserves the complete fallback font-family value', async () => {
		const family = 'Ubuntu Mono, Courier New, Courier, monospace';
		const editor = await TestEditor.create(
			{ font: { family: { supportAllValues: true, options: [family] } } },
			[ParagraphEditing, FontFamilyEditing],
		);
		editor.setData('<p>fallbacks</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('fontFamily', { value: family });

		expect(text.getAttribute('fontFamily')).toBe(family);
		expect(editor.getData()).toContain(`font-family: ${family}`);
		await editor.destroy();
	});
});
