// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, GeneralHtmlSupport],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('reverse row 24375 / tinymce#1601', () => {
	it('strips CSS expression values even when the identifier is split by comments', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: { allow: [{ name: 'span', styles: true }] },
		});

		editor.setData('<p><span style="x:exp/**/ression(alert(1)); color:red">xss</span></p>');

		expect(editor.getData()).toContain('color: red');
		expect(editor.getData()).not.toMatch(/exp\s*\/\*\*\/\s*ression|expression\s*\(/i);
		await editor.destroy();
	});
});
