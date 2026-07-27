// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../../link/src/index.js';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, LinkEditing, GeneralHtmlSupport],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('reverse row 28690 / tinymce#7006', () => {
	it('insertHtml keeps an allowed link wrapping block figure content', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});

		editor.data.insertHtml('<a href="/promo"><figure class="image"><img src="/promo.png" alt="Promo"></figure></a>');

		const data = editor.getData();
		expect(data).toContain('<a href="/promo">');
		expect(data).toContain('<figure class="image">');
		expect(data.indexOf('<figure')).toBeGreaterThan(data.indexOf('<a href="/promo">'));
		expect(data.indexOf('</figure>')).toBeLessThan(data.indexOf('</a>'));
		expect(data).not.toContain('<figure class="image"><a');
		await editor.destroy();
	});
});
