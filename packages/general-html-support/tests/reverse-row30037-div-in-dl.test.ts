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

describe('reverse row 30037 / tinymce#10865 div grouping inside dl', () => {
	it('preserves an explicitly allowed div grouping dt/dd children inside a dl', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'dl', attributes: true, classes: true, styles: true },
					{ name: 'div', attributes: true, classes: true, styles: true },
					{ name: 'dt', attributes: true, classes: true, styles: true },
					{ name: 'dd', attributes: true, classes: true, styles: true },
				],
			},
		});
		try {
			const html =
				'<dl class="accordion"><div class="accordion-item"><dt>Title</dt><dd>Content</dd></div></dl>';

			editor.setData(html);

			expect(editor.getData()).toBe(html);
		} finally {
			await editor.destroy();
		}
	});
});
