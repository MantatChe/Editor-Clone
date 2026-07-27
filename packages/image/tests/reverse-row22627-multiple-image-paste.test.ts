// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { TestEditor } from './_helpers.js';

function createMultiImagePasteEvent(files: readonly File[]): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			files: Object.assign([...files], { item: (index: number) => files[index] ?? null, length: files.length }),
			items: Object.assign(
				files.map(file => ({ kind: 'file', type: file.type, getAsFile: () => file })),
				{ length: files.length },
			),
			getData: () => '',
			setData: vi.fn(),
		},
	} as unknown as ClipboardEvent;
}

async function waitForImages(editor: TestEditor, count: number): Promise<void> {
	for (let i = 0; i < 40 && (editor.getData().match(/<img /g) ?? []).length < count; i++) {
		await new Promise(resolve => setTimeout(resolve, 5));
	}
}

describe('reverse row 22627 / slab/quill#3673 multiple pasted images', () => {
	it('inserts every standalone image file from one clipboard paste in order', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createMultiImagePasteEvent([
			new File(['one'], 'one.png', { type: 'image/png' }),
			new File(['two'], 'two.png', { type: 'image/png' }),
		]);

		editor.editing.view.fire('paste', event);
		await waitForImages(editor, 2);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData().match(/<img /g)?.length).toBe(2);
		await editor.destroy();
	});

	it('uploads every standalone image file from one clipboard paste in order when an upload adapter is configured', async () => {
		const adapter = vi.fn(context => ({
			async upload() {
				return { src: `/uploads/${context.file.name}`, alt: context.file.name };
			},
		}));
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			image: { upload: { adapter } },
		});
		const event = createMultiImagePasteEvent([
			new File(['one'], 'one.png', { type: 'image/png' }),
			new File(['two'], 'two.png', { type: 'image/png' }),
		]);

		editor.editing.view.fire('paste', event);
		for (let i = 0; i < 40 && !editor.getData().includes('/uploads/two.png'); i++) {
			await new Promise(resolve => setTimeout(resolve, 5));
		}

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(adapter).toHaveBeenCalledTimes(2);
		expect(editor.getData()).toContain('/uploads/one.png');
		expect(editor.getData()).toContain('/uploads/two.png');
		expect(editor.getData().indexOf('/uploads/one.png')).toBeLessThan(editor.getData().indexOf('/uploads/two.png'));
		await editor.destroy();
	});
});
