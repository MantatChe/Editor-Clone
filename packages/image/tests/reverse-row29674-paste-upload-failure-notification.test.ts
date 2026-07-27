// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { TestEditor } from './_helpers.js';
import type { ImageUploadAdapterFactory } from '../src/index.js';

describe('reverse row 29674 / tinymce#9519 pasted image upload failure', () => {
	it('removes the failed pasted image and presents the adapter error to the user', async () => {
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				throw new Error('image size is too big!');
			},
		});
		const editor = await TestEditor.create({
			image: {
				upload: {
					adapter,
				},
			},
		});
		const file = new File([new Uint8Array(2_000_001)], 'oversized.png', { type: 'image/png' });
		const event = createSingleImageFilePasteEvent(file);
		let failed = false;
		editor.on('imageUpload:failed', () => {
			failed = true;
		});

		editor.editing.view.fire('paste', event);
		await waitFor(() => failed);

		const notification = document.querySelector<HTMLElement>('[data-editor-clone-image-upload-notification="error"]');
		expect(failed).toBe(true);
		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p></p>');
		expect(notification?.getAttribute('role')).toBe('alert');
		expect(notification?.textContent).toContain('image size is too big!');
		notification?.querySelector<HTMLButtonElement>('button')?.click();
		expect(notification?.hidden).toBe(true);
		expect(notification?.style.display).toBe('none');

		await editor.destroy();
	});

	it('does not misreport an intentional upload cancellation as a failure', async () => {
		let uploadId = '';
		let release!: () => void;
		const adapter: ImageUploadAdapterFactory = context => {
			uploadId = context.uploadId;
			return {
				async upload() {
					await new Promise<void>(resolve => {
						release = resolve;
					});
					return { src: '/uploads/late.png' };
				},
				abort() {
					release();
				},
			};
		};
		const editor = await TestEditor.create({ image: { upload: { adapter } } });
		const pending = editor.execute('uploadImage', {
			file: new File(['png'], 'cancelled.png', { type: 'image/png' }),
		}) as Promise<null>;

		await waitFor(() => uploadId.length > 0);
		expect(editor.execute('abortImageUpload', { uploadId })).toBe(true);
		await pending;

		expect(document.querySelector('[data-editor-clone-image-upload-notification="error"]')).toBeNull();
		await editor.destroy();
	});
});

function createSingleImageFilePasteEvent(file: File): ClipboardEvent {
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
			getData: () => '',
			setData: vi.fn(),
		},
	} as unknown as ClipboardEvent;
}

async function waitFor(predicate: () => boolean): Promise<void> {
	for (let attempt = 0; attempt < 40; attempt++) {
		if (predicate()) return;
		await new Promise<void>(resolve => setTimeout(resolve, 5));
	}
}
