// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { type ImageUploadAdapterFactory } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 28140 / tinymce#6034 JFIF upload', () => {
	it('accepts JFIF image files by extension even when the browser leaves MIME type empty', async () => {
		let adapterFileName = '';
		const adapter: ImageUploadAdapterFactory = context => {
			adapterFileName = context.file.name;
			return {
				async upload() {
					return { src: '/uploads/photo.jfif', alt: 'uploaded jfif' };
				},
			};
		};
		const editor = await TestEditor.create({ image: { upload: { adapter } } });
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		const result = (await editor.execute('uploadImage', {
			file: new File(['jfif'], 'photo.jfif', { type: '' }),
			previewSrc: PNG,
		})) as { src: string } | null;

		expect(adapterFileName).toBe('photo.jfif');
		expect(result?.src).toBe('/uploads/photo.jfif');
		expect(editor.getData()).toContain('src="/uploads/photo.jfif"');
		await editor.destroy();
	});
});
