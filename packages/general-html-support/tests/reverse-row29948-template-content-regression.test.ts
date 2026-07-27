// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, GeneralHtmlSupport],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('reverse worker row 29948 / tinymce#10361 template content regression', () => {
	it('preserves explicitly allowed template element content across setData/getData', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'template', attributes: true }],
			},
		});

		editor.setData('<template id="card-template"><p>Template body</p></template><p>After</p>');

		expect(editor.getData()).toBe('<template id="card-template"><p>Template body</p></template><p>After</p>');
		await editor.destroy();
	});
});
