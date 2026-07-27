// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

const MULTILANG_HTML =
	'<span lang="en" class="multilang"><p>English text 1</p></span>' +
	'<span lang="de" class="multilang"><p>German text 1</p></span>' +
	'<p>break</p>' +
	'<span lang="en" class="multilang"><p>English text 2</p></span>' +
	'<span lang="de" class="multilang"><p>German text 2</p></span>';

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

describe('reverse row 29746 / tinymce#9720 multilang wrappers around blocks', () => {
	it('preserves explicitly allowed span > paragraph source shape across repeated source round-trips', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: ['lang'], classes: ['multilang'] }, { name: 'p' }],
			},
			initialData: MULTILANG_HTML,
		});
		try {
			expect(editor.getData()).toBe(MULTILANG_HTML);

			editor.setData(editor.getData());
			expect(editor.getData()).toBe(MULTILANG_HTML);
		} finally {
			await editor.destroy();
		}
	});

	it('retains the invalid-but-explicit structure without retaining unsafe descendant attributes', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'span', attributes: ['lang'], classes: ['multilang'] },
					{ name: 'p', attributes: true },
				],
			},
			initialData:
				'<span lang="en" class="multilang" onclick="alert(1)">' + '<p onmouseover="alert(2)">Safe</p></span>',
		});
		try {
			expect(editor.getData()).toBe('<span lang="en" class="multilang"><p>Safe</p></span>');
		} finally {
			await editor.destroy();
		}
	});
});
