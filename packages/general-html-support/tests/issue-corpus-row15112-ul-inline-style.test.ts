// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '../../list/src/index.js';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}, plugins: ReadonlyArray<PluginConstructor> = [Paragraph, List, GeneralHtmlSupport]) {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('issue corpus row 15112 / reference-editor#17595', () => {
	it('preserves explicitly allowed inline styles on unordered lists', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: { allow: [{ name: 'ul', styles: true }] },
		});
		editor.setData('<ul style="list-style:none;padding:0"><li>One</li><li>Two</li></ul>');

		expect(editor.getData()).toContain('<ul style="list-style: none; padding: 0">');
		await editor.destroy();
	});
});
