// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../../classic-editor/src/index.js';
import { Image } from '../src/index.js';

describe('row 29866 / tinymce#10049: automatic image load retry', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
		vi.unstubAllGlobals();
	});

	it('retries network and retryable HTTP failures before showing a successful preview', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockRejectedValueOnce(new TypeError('temporary CDN outage'))
			.mockResolvedValueOnce(new Response('', { status: 503 }))
			.mockResolvedValueOnce(
				new Response(new Blob(['image'], { type: 'image/png' }), { status: 200 }),
			);
		vi.stubGlobal('fetch', fetchMock);
		const NativeURL = URL;
		class TestURL extends NativeURL {
			static override createObjectURL = vi.fn(() => 'blob:editor-clone-retried-image');
			static override revokeObjectURL = vi.fn();
		}
		vi.stubGlobal('URL', TestURL);
		const source = document.createElement('div');
		document.body.append(source);

		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Image],
			toolbar: { items: [] },
			image: {
				load: {
					retry: {
						attempts: 2,
						baseDelayMs: 1,
						maxDelayMs: 1,
					},
				},
			},
			initialData: '<figure class="image"><img src="https://cdn.example.test/photo.png"></figure>',
		});

		for (
			let index = 0;
			index < 30 &&
			editor.ui.view.editableView.element!.querySelector('img')?.getAttribute('src') !==
				'blob:editor-clone-retried-image';
			index++
		) {
			await new Promise(resolve => setTimeout(resolve, 5));
		}

		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(editor.ui.view.editableView.element!.querySelector('img')?.getAttribute('src')).toBe(
			'blob:editor-clone-retried-image',
		);
		expect(editor.getData()).toContain('src="https://cdn.example.test/photo.png"');
	});

	it('does not retry permanent HTTP failures and exposes a terminal error state', async () => {
		const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
			new Response('', { status: 404 }),
		);
		vi.stubGlobal('fetch', fetchMock);
		const source = document.createElement('div');
		document.body.append(source);

		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, Image],
			toolbar: { items: [] },
			image: {
				load: {
					retry: { attempts: 3, baseDelayMs: 1 },
				},
			},
			initialData: '<figure class="image"><img src="https://cdn.example.test/missing.png"></figure>',
		});
		const image = editor.ui.view.editableView.element!.querySelector('img')!;

		for (
			let index = 0;
			index < 20 &&
			image.getAttribute('data-editor-clone-authenticated-load') !== 'error';
			index++
		) {
			await new Promise(resolve => setTimeout(resolve, 5));
		}

		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(image.getAttribute('data-editor-clone-authenticated-load')).toBe('error');
		expect(image.getAttribute('data-editor-clone-authenticated-load-error')).toContain('404');
	});
});
