// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}, plugins: ReadonlyArray<PluginConstructor> = [Paragraph, GeneralHtmlSupport]) {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('issue corpus row 14978 / reference-editor#17295', () => {
	it('keeps one allowed q element around mixed inline content', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: { allow: [{ name: 'q', attributes: true, classes: true, styles: true }] },
		});

		editor.setData('<p><q>quoted <strong>bold</strong><em> italic</em><u> under</u><br>tail</q></p>');
		const data = editor.getData();

		expect((data.match(/<q\b/g) ?? []).length).toBe(1);
		expect(data).toContain('<q>');
		expect(data).toContain('<strong>bold</strong>');
		expect(data).toContain('<br>');
		expect(data).toContain('tail</q>');
		await editor.destroy();
	});
});
