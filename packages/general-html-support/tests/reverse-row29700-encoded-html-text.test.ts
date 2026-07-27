// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
		return editor;
	}
}

describe('reverse row 29700 / tinymce#9596 encoded HTML loaded from a database', () => {
	it('keeps encoded anchor/div markup as paragraph text instead of reparsing or correcting it', async () => {
		const storedData =
			'<p>&lt;a class="fl1 page" name="59"&gt;&lt;div style="color: gray;"&gt;page 59 &lt;/div&gt;&lt;/a&gt;</p>';
		const editor = await TestEditor.create();

		editor.setData(storedData);

		expect(editor.getData()).toBe(storedData);
		expect(editor.model.getRoot('main')?.getChild(0)?.getChild(0)?.data).toBe(
			'<a class="fl1 page" name="59"><div style="color: gray;">page 59 </div></a>',
		);

		await editor.destroy();
	});
});
