// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '../src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph]);
		return editor;
	}
}

describe('row 29882 / tinymce#10099: raw entity encoding', () => {
	it('returns a literal greater-than character in raw output mode', async () => {
		const editor = await TestEditor.create({ entity_encoding: 'raw' });
		editor.setData('<p>The two numbers A&gt;B</p>');

		expect(editor.getData({ format: 'raw' })).toBe('<p>The two numbers A>B</p>');
		expect(editor.getData({ format: 'html' })).toBe('<p>The two numbers A&gt;B</p>');
		expect(editor.getData()).toBe('<p>The two numbers A>B</p>');

		await editor.destroy();
	});
});
