// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
		return editor;
	}
}

describe('reverse row 29948 / tinymce#10361 template element content', () => {
	it('round-trips children stored in an explicitly allowed template element', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'template', classes: ['component'] },
					{ name: 'div' },
				],
			},
		});
		const input = '<template class="component"><div>i am child</div></template>';

		editor.setData(input);

		expect(editor.getData()).toBe(input);
		await editor.destroy();
	});
});
