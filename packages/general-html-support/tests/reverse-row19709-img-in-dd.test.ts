// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '../../list/src/index.js';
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

describe('issue corpus row 16123 / reference-editor#19709', () => {
	it('keeps an image inside a div inside a definition-description', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [
						{ name: 'dl', attributes: true, classes: true, styles: true },
						{ name: 'dd', attributes: true, classes: true, styles: true },
						{ name: 'div', attributes: true, classes: true, styles: true },
						{ name: 'h3', attributes: true, classes: true, styles: true },
						{ name: 'p', attributes: true, classes: true, styles: true },
						{ name: 'img', attributes: true, classes: true, styles: true },
					],
				},
			},
			[Paragraph, List, GeneralHtmlSupport],
		);
		try {
			const data =
				'<dl><dd><h3>Heading 1</h3><p>Text</p><p>More text</p>' +
				'<div><img src="example.com/image.jpg"></div></dd></dl>';
			editor.setData(data);

			const output = editor.getData();
			expect(output).toContain('<dd>');
			expect(output).toContain('<div><img src="example.com/image.jpg"></div>');
			expect(output.indexOf('<dd>')).toBeLessThan(output.indexOf('<div><img'));
			expect(output).not.toContain('<dl><div>');
			expect(output).not.toContain('image.jpg</div>');
		} finally {
			await editor.destroy();
		}
	});
});
