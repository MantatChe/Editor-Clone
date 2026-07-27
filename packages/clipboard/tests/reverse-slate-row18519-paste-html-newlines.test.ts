// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';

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

describe('exact replay row 18519 / slate#3710', () => {
	it('does not add blank paragraphs around a pasted HTML paragraph', async () => {
		const editor = new Editor({ initialData: '<p></p>' });
		await editor._bootstrap([Paragraph, Clipboard]);
		try {
			editor.editing.view.fire('paste', paste('<p>same text</p>'));
			expect(editor.getData()).toBe('<p>same text</p>');
		} finally {
			await editor.destroy();
		}
	});
});
