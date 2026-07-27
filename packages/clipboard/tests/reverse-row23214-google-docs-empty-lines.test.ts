// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createGoogleDocsPasteEvent(): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => {
				if (type === 'text/html') {
					return '<meta name="generator" content="Google Docs"><p>Text1</p><p><br></p><p>Text2</p><p>&nbsp;</p><p>Text3</p>';
				}
				if (type === 'text/plain') return 'Text1\n\nText2\n\nText3';
				return '';
			},
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 23214 / quill#4577 Google Docs empty-line paste', () => {
	it('preserves empty Google Docs paragraphs as sibling empty paragraphs, not nested paragraphs', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);
		const event = createGoogleDocsPasteEvent();

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Text1</p><p></p><p>Text2</p><p>&nbsp;</p><p>Text3</p>');
		expect(editor.getData()).not.toContain('<p><p>');
		await editor.destroy();
	});
});
