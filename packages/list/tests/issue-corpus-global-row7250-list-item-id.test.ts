// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { List } from '../src/index.js';

class Row7250Editor extends Editor {
	static async create(config: EditorCreateConfig): Promise<Row7250Editor> {
		const editor = new Row7250Editor(config);
		await editor._bootstrap([Paragraph, List, GeneralHtmlSupport]);
		return editor;
	}
}

describe('issue corpus global row 7250 / reference-editor#5784', () => {
	it('preserves an allowed id on a list item during a data round-trip', async () => {
		const editor = await Row7250Editor.create({
			generalHtmlSupport: {
				allow: [{ name: 'li', attributes: ['id'] }],
			},
		});
		try {
			editor.setData('<ul><li id="thisisID">item</li></ul>');
			expect(editor.getData()).toContain('<li id="thisisID">item</li>');
		} finally {
			await editor.destroy();
		}
	});
});
