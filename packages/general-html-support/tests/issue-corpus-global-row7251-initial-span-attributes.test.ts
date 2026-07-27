// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { GeneralHtmlSupport } from '../src/index.js';
import { Paragraph } from '@editor-clone/paragraph';

class Row7251Editor extends Editor {
	static async create(config: EditorCreateConfig): Promise<Row7251Editor> {
		const editor = new Row7251Editor(config);
		await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
		return editor;
	}
}

describe('issue corpus global row 7251 / reference-editor#5785', () => {
	it('preserves the initial span attributes and paragraph style', async () => {
		const editor = await Row7251Editor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'p', attributes: true, classes: true, styles: true },
					{ name: 'span', attributes: true, classes: true, styles: true },
				],
			},
		});
		try {
			editor.setData(
				'<p style="text-indent: 2em;"></p><span id="var_9926108136793732" contenteditable="false" class="spanVarBtn" ref="common_feeAmount">variables</span>',
			);

			const data = editor.getData();
			expect(data).toContain('<p style="text-indent: 2em"></p>');
			expect(data).toContain(
				'<span id="var_9926108136793732" contenteditable="false" class="spanVarBtn" ref="common_feeAmount">variables</span>',
			);
		} finally {
			await editor.destroy();
		}
	});
});
