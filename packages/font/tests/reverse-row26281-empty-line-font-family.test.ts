// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HardBreak } from '../../hard-break/src/index.js';
import { FontFamilyEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('reverse row 26281 / tinymce#3636 empty styled line font-family', () => {
	it('preserves the font family on an empty line represented by a styled hard break', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, HardBreak, FontFamilyEditing]);

		editor.setData(
			'<p><span style="font-family: impact, chicago">session1</span></p>' +
				'<p><span style="font-family: impact, chicago"><br data-mce-bogus="1" id="ext-gen2145"></span></p>' +
				'<p><span style="font-family: impact, chicago">session2</span></p>',
		);

		const root = editor.model.getRoot('main')!;
		const emptyLine = root.getChild(1) as model.Element;

		expect(emptyLine.name).toBe('paragraph');
		expect(emptyLine.getAttribute('fontFamily')).toBe('impact, chicago');

		const data = editor.getData();
		expect(data).toContain('session1');
		expect(data).toContain('session2');
		expect(data).toContain('<p style="font-family: impact, chicago"><br data-mce-bogus="1" id="ext-gen2145"></p>');
		expect(data).not.toContain('<p><br data-mce-bogus="1" id="ext-gen2145"></p>');

		await editor.destroy();
	});
});
