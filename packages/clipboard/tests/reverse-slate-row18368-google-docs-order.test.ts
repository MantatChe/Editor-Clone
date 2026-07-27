// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { ListEditing } from '../../list/src/index.js';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	static async create(): Promise<TestEditor> {
		const editor = new TestEditor({ initialData: '<p></p>' });
		await editor._bootstrap([Paragraph, ListEditing, Clipboard]);
		return editor;
	}
}

function paste(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: { length: 0, item: () => null },
			items: [],
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('exact replay row 18368 / slate#3457', () => {
	it('keeps Google-Docs-style paragraphs and ordered lists in source order', async () => {
		const editor = await TestEditor.create();
		try {
			editor.editing.view.fire(
				'paste',
				paste('<p>Paragraph 1</p><ol><li>One</li><li>Two</li></ol><p>Paragraph 2</p>'),
			);
			expect(editor.getData()).toBe('<p>Paragraph 1</p><ol><li>One</li><li>Two</li></ol><p>Paragraph 2</p>');
		} finally {
			await editor.destroy();
		}
	});
});
