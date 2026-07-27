// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';
import type { ImageUploadAdapterFactory } from '../src/index.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 28370 / tinymce#6459 uppercase image extensions', () => {
	it('accepts image uploads with uppercase filename extensions when the browser omits the MIME type', async () => {
		let adapterFileName = '';
		const adapter: ImageUploadAdapterFactory = context => {
			adapterFileName = context.file.name;
			return {
				async upload() {
					return { src: '/uploads/photo.jpg', alt: 'uploaded uppercase jpeg' };
				},
			};
		};
		const editor = await TestEditor.create({ image: { upload: { adapter } } });
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		const file = new File(['jpeg-bytes'], 'PHOTO.JPG', { type: '' });
		const result = (await editor.execute('uploadImage', { file, previewSrc: PNG })) as { src: string } | null;

		expect(result).toMatchObject({ src: '/uploads/photo.jpg' });
		expect(adapterFileName).toBe('PHOTO.JPG');
		expect(editor.getData()).toBe(
			'<p>Before</p><figure class="image"><img src="/uploads/photo.jpg" alt="uploaded uppercase jpeg"></figure><p></p>',
		);
		await editor.destroy();
	});
});
