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

describe('reverse row 19468 / reference-editor#19468', () => {
	it('keeps allowed Office namespace content as content instead of an unsafe placeholder', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: { allow: [{ name: /.*/, attributes: true, classes: true, styles: true }] },
		});
		editor.setData('<div><o:smarttagtype>Content</o:smarttagtype></div>');

		expect(editor.getData()).toBe('<div>Content</div>');
		expect(editor.getData()).not.toContain('data-ck-unsafe-element');
		await editor.destroy();
	});
});
