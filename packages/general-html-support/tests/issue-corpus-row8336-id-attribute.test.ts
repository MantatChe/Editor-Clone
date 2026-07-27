// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
		return editor;
	}
}

describe('issue corpus row 8336 / reference-editor#7369', () => {
	it('preserves an explicitly allowed id attribute on a paragraph', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: { allow: [{ name: 'p', attributes: ['id'] }] },
		});
		editor.setData('<p id="intro">Content</p>');

		expect(editor.getData()).toBe('<p id="intro">Content</p>');
		await editor.destroy();
	});
});
