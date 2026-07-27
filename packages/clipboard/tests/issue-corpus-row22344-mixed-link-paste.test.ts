// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Clipboard } from '../src/index.js';
import { LinkEditing } from '../../link/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { TestEditor } from './_helpers.js';

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: { getData: (type: string) => (type === 'text/html' ? html : '') },
	} as unknown as ClipboardEvent;
}

describe('issue corpus row 22344 / quill#3321', () => {
	it('does not propagate link attributes into plain text between linked runs', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard, LinkEditing]);
		const event = createHtmlPasteEvent(
			'<p><a href="https://first.example">first</a> plain <a href="https://second.example">second</a></p>',
		);
		editor.editing.view.fire('paste', event);

		expect(editor.getData()).toBe(
			'<p><a href="https://first.example" target="_blank" rel="noopener noreferrer">first</a> plain <a href="https://second.example" target="_blank" rel="noopener noreferrer">second</a></p>',
		);
		await editor.destroy();
	});
});
