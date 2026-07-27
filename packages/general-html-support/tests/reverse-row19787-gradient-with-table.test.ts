// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { GeneralHtmlSupport } from '../src/index.js';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Table, GeneralHtmlSupport],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('issue corpus row 16144 / reference-editor#19787', () => {
	it('preserves an allowed linear-gradient div when table properties are loaded', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'div', attributes: true, classes: true, styles: true }],
			},
		});
		try {
			const data = '<div style="background:linear-gradient(red, blue)">Outside table</div>';
			editor.setData(data);
			expect(editor.getData()).toContain('background: linear-gradient(red, blue)');
			expect(editor.getData()).toContain('Outside table');
		} finally {
			await editor.destroy();
		}
	});
});
