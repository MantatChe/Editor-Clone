// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { TestEditor } from './_helpers.js';

function createAlreadyPreventedImagePasteEvent(): ClipboardEvent {
	const file = new File(['png'], 'custom-handler.png', { type: 'image/png' });
	const fileItem = {
		kind: 'file',
		type: file.type,
		getAsFile: () => file,
	};
	return {
		defaultPrevented: true,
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
			getData: (type: string) => (type === 'text/html' ? '<img alt="custom upload placeholder">' : ''),
			setData: vi.fn(),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 22004 / slab/quill#2914 prevented image paste', () => {
	it('does not insert an image when a custom paste handler already prevented the paste event', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const event = createAlreadyPreventedImagePasteEvent();

		editor.editing.view.fire('paste', event);
		for (let i = 0; i < 20 && editor.getData() === '<p></p>'; i++) {
			await new Promise<void>(resolve => setTimeout(resolve, 5));
		}

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});
});
