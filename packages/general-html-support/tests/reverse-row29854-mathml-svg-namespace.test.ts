// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(): Promise<TestEditor> {
		const editor = new TestEditor({
			generalHtmlSupport: {
				allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
			},
		});
		await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
		return editor;
	}
}

describe('row 29854 / tinymce#10007: MathML and SVG namespaces', () => {
	it('preserves direct MathML and SVG namespace trees through the public data pipeline', async () => {
		const editor = await TestEditor.create();
		const input =
			'<div class="scientific-content">' +
			'<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">' +
			'<mrow><mi>x</mi><mo>+</mo><mn>1</mn></mrow>' +
			'</math>' +
			'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 20 20">' +
			'<use xlink:href="/symbols.svg#axis"></use>' +
			'</svg>' +
			'</div>';

		editor.setData(input);

		expect(editor.getData()).toBe(input);
		await editor.destroy();
	});
});
