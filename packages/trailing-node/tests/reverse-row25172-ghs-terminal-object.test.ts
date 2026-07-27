// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport, HTML_OBJECT_MODEL } from '@editor-clone/general-html-support';
import { Paragraph } from '@editor-clone/paragraph';
import { TrailingNode } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

describe('reverse row 25172 / tinymce#2398', () => {
	it('adds an editable landing paragraph after a terminal preserved div object', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<div class="foundation-row"><p>Column content</p></div>',
				generalHtmlSupport: {
					allow: [{ name: 'div', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, TrailingNode],
		);

		expect(root(editor).childCount).toBe(2);
		expect(child(editor, 0).name).toBe(HTML_OBJECT_MODEL);
		expect(child(editor, 1).name).toBe('paragraph');
		expect(editor.getData()).toBe('<div class="foundation-row"><p>Column content</p></div><p></p>');
		await editor.destroy();
	});
});
