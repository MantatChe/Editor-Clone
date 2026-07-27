// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Clipboard } from '../../clipboard/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Image } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function createWordTextAndImagePasteEvent(): ClipboardEvent {
	const file = new File(['png'], 'word-clipboard.png', { type: 'image/png' });
	const fileItem = {
		kind: 'file',
		type: file.type,
		getAsFile: () => file,
	};

	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: {
				length: 1,
				item: (index: number) => (index === 0 ? file : null),
			},
			items: {
				0: fileItem,
				length: 1,
			},
			getData: (type: string) => {
				if (type === 'text/html') return '<p>Caption copied from Word</p>';
				if (type === 'text/plain') return 'Caption copied from Word';
				return '';
			},
			setData: vi.fn(),
		},
	} as unknown as ClipboardEvent;
}

async function waitForImage(editor: TestEditor): Promise<string> {
	for (let i = 0; i < 40 && !editor.getData().includes('<figure class="image"'); i++) {
		await new Promise<void>(resolve => setTimeout(resolve, 5));
	}
	return editor.getData();
}

describe('reverse row 22270 / slab/quill#3233 Word text plus image paste', () => {
	it('keeps the text/html payload and also inserts the clipboard image file', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard, Image]);
		const event = createWordTextAndImagePasteEvent();

		editor.editing.view.fire('paste', event);
		const data = await waitForImage(editor);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(data).toContain('<p>Caption copied from Word</p>');
		expect(data).toContain('<figure class="image"><img src="data:image/png;base64,');
		await editor.destroy();
	});
});
