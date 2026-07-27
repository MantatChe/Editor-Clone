// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../../link/src/index.js';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, LinkEditing, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function createEdgeAddressBarPasteEvent(url: string, title: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => {
				if (type === 'text/plain') return url;
				if (type === 'text/html') return `<a href="${url}">${title}</a>`;
				return '';
			},
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 28676 / tinymce#6979 Edge URL paste', () => {
	it('pastes the copied address-bar URL text instead of the page title HTML link', async () => {
		const url = 'https://example.com/articles/edge-url';
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		const event = createEdgeAddressBarPasteEvent(url, 'Readable page title');
		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(`<p>${url}</p>`);
		expect(editor.getData()).not.toContain('Readable page title');
		await editor.destroy();
	});
});
