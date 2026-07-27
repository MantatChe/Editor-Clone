// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Clipboard } from '../../clipboard/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Image } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 16808 / slate#724', () => {
	it('keeps both source text and an image file from a mixed clipboard payload', async () => {
		const file = new File(['png'], 'source-image.png', { type: 'image/png' });
		const event = {
			preventDefault: vi.fn(),
			clipboardData: {
				files: { length: 1, item: (index: number) => (index === 0 ? file : null) },
				items: { 0: { kind: 'file', type: 'image/png', getAsFile: () => file }, length: 1 },
				getData: (type: string) => (type === 'text/html' ? '<p>source text</p>' : type === 'text/plain' ? 'source text' : ''),
			},
		} as unknown as ClipboardEvent;
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard, Image]);
		try {
			editor.editing.view.fire('paste', event);
			for (let i = 0; i < 40 && !editor.getData().includes('<figure class="image"'); i++) {
				await new Promise<void>(resolve => setTimeout(resolve, 5));
			}

			expect(event.preventDefault).toHaveBeenCalledTimes(1);
			expect(editor.getData()).toContain('<p>source text</p>');
			expect(editor.getData()).toContain('<figure class="image"><img src="data:image/png;base64,');
		} finally {
			await editor.destroy();
		}
	});
});
