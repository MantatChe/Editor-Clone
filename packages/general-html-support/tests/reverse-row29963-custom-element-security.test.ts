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

describe('reverse row 29963 / tinymce#10428 interactive custom element boundary', () => {
	it('preserves explicitly allowed custom-element data without executing content-authored event handlers', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [{ name: 'my-interactive-card', attributes: ['data-id'] }],
			},
		});
		editor.setData(
			'<my-interactive-card data-id="42" onclick="globalThis.__unsafeCustomElementClick=true">Card</my-interactive-card>',
		);

		expect(editor.getData()).toBe('<my-interactive-card data-id="42">Card</my-interactive-card>');
		const editingElement = editor.editing.view
			.getRoot('main')
			?.getChild(0) as { getAttribute(name: string): string | undefined } | undefined;
		expect(editingElement?.getAttribute('contenteditable')).toBe('false');
		expect(editingElement?.getAttribute('onclick')).toBeUndefined();
		expect((globalThis as { __unsafeCustomElementClick?: boolean }).__unsafeCustomElementClick).toBeUndefined();
		await editor.destroy();
	});
});
