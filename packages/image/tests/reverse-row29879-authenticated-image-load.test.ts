// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../../classic-editor/src/index.js';
import { Image } from '../src/index.js';

describe('row 29879 / tinymce#10090: authenticated image rendering', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
		vi.unstubAllGlobals();
	});

	it('loads the editing preview through fetch headers while preserving the data URL', async () => {
		const fetchMock = vi.fn(async () => new Response(new Blob(['private-image'], { type: 'image/png' })));
		vi.stubGlobal('fetch', fetchMock);
		const NativeURL = URL;
		class TestURL extends NativeURL {
			static override createObjectURL = vi.fn(() => 'blob:editor-clone-private-image');
			static override revokeObjectURL = vi.fn();
		}
		vi.stubGlobal('URL', TestURL);

		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Image],
			toolbar: { items: [] },
			image: {
				load: {
					urlPrefix: 'http://127.0.0.1:8080',
					headers: { Authorization: 'Bearer editor-token' },
					credentials: 'include',
				},
			},
			initialData: '<figure class="image"><img src="/uploads/private.png" alt="Private"></figure>',
		});

		for (
			let index = 0;
			index < 20 &&
			editor.ui.view.editableView.element!.querySelector('img')?.getAttribute('src') !==
				'blob:editor-clone-private-image';
			index++
		) {
			await new Promise(resolve => setTimeout(resolve, 5));
		}

		expect(fetchMock).toHaveBeenCalledWith(
			'http://127.0.0.1:8080/uploads/private.png',
			expect.objectContaining({
				headers: { Authorization: 'Bearer editor-token' },
				credentials: 'include',
			}),
		);
		expect(editor.ui.view.editableView.element!.querySelector('img')?.getAttribute('src')).toBe(
			'blob:editor-clone-private-image',
		);
		expect(editor.getData()).toContain('src="/uploads/private.png"');
	});
});
