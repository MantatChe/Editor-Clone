// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, FontSizeEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('issue corpus row 26455 / tinymce#3828', () => {
	it('preserves each run font size when bold is applied across mixed sizes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontSizeEditing, BoldEditing]);
		editor.setData('<p><span style="font-size:18px">first</span><span style="font-size:24px">second</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end'))),
		);

		editor.execute('bold');

		const output = editor.getData();
		expect(output).toContain('font-size: 18px');
		expect(output).toContain('font-size: 24px');
		expect(output).toContain('<strong>first</strong>');
		expect(output).toContain('<strong>second</strong>');
		await editor.destroy();
	});
});
