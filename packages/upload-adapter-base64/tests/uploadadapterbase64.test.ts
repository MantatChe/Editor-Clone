// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import {
	Base64ImageUploadAdapter,
	Base64UploadAdapter,
	createBase64UploadAdapterFactory,
	isBase64UploadAdapterFactory,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function pngFile(contents = 'png'): File {
	return new File([contents], 'tiny-pixel.png', { type: 'image/png' });
}

describe('Base64UploadAdapter', () => {
	it('installs an image upload adapter that saves uploaded images as base64 HTML data', async () => {
		const editor = await TestEditor.create({ base64UploadAdapter: { inferAltFromFilename: true } });

		const result = (await editor.execute('uploadImage', { file: pngFile() })) as { src: string; alt: string };

		expect(result.src).toMatch(/^data:image\/png;base64,/);
		expect(result.alt).toBe('tiny pixel');
		expect(editor.getData()).toBe(
			`<figure class="image"><img src="${result.src}" alt="tiny pixel"></figure><p></p>`,
		);
		await editor.destroy();
	});

	it('can be installed through an explicit factory without the plugin replacing it', async () => {
		const factory = createBase64UploadAdapterFactory({ inferAltFromFilename: true });
		expect(isBase64UploadAdapterFactory(factory)).toBe(true);
		const editor = await TestEditor.create({ image: { upload: { adapter: factory } } }, [Base64UploadAdapter]);

		const result = (await editor.execute('uploadImage', { file: pngFile('custom') })) as {
			src: string;
			alt: string;
		};

		expect(result.src).toContain('data:image/png;base64,');
		expect(result.alt).toBe('tiny pixel');
		await editor.destroy();
	});

	it('rejects competing upload adapters instead of silently overriding them', async () => {
		await expect(
			TestEditor.create({
				image: {
					upload: {
						adapter: () => ({
							async upload() {
								return { src: '/uploads/file.png' };
							},
						}),
					},
				},
			}),
		).rejects.toThrow('conflicts with an existing image.upload.adapter');
	});

	it('keeps the preview placeholder and reports a clean error when the file is too large', async () => {
		const editor = await TestEditor.create({ base64UploadAdapter: { maxBytes: 2 } });
		const result = (await editor.execute('uploadImage', { file: pngFile('too-large') })) as null;

		expect(result).toBeNull();
		expect(editor.getData()).toContain('data:image/png;base64,');
		const root = editor.model.getRoot('main')!;
		const image = root.getChild(0)!;
		expect(image.getAttribute('uploadStatus')).toBe('error');
		expect(String(image.getAttribute('uploadError'))).toContain('too large');
		await editor.destroy();
	});

	it('supports aborting through the image upload context signal', async () => {
		const controller = new AbortController();
		controller.abort();
		const adapter = new Base64ImageUploadAdapter(
			{
				file: pngFile(),
				uploadId: 'u1',
				signal: controller.signal,
				update: vi.fn(),
			},
			{
				enabled: true,
				maxBytes: 100,
				allowedMimeTypes: ['image/png'],
				inferAltFromFilename: false,
			},
		);

		await expect(adapter.upload()).rejects.toThrow('aborted');
	});
});
