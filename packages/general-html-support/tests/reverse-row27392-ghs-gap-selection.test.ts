// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport, HTML_OBJECT_MODEL } from '../src/index.js';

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

describe('reverse row 27392 / tinymce#4876', () => {
	it('keeps the caret after adjacent non-editable GHS objects instead of clamping into the last object', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
			},
			initialData:
				'<span contenteditable="false" data-token="one">ONE</span>' +
				'<span contenteditable="false" data-token="two">TWO</span>',
		});
		const root = editor.model.getRoot('main')!;

		expect(root.childCount).toBe(2);
		expect((root.getChild(0) as model.Element).name).toBe(HTML_OBJECT_MODEL);
		expect((root.getChild(1) as model.Element).name).toBe(HTML_OBJECT_MODEL);

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root, root.maxOffset));
		});

		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(root.maxOffset);
		await editor.destroy();
	});
});
