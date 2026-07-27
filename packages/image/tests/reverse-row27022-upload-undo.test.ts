// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Undo } from '../../undo/dist/index.js';
import { Image, type ImageUploadAdapterFactory } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 27022 / tinymce#4468', () => {
	it('treats image upload placeholder insertion and completion as one undo step', async () => {
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				return { src: '/uploads/dropped.png', alt: 'Dropped' };
			},
		});
		const editor = await TestEditor.create(
			{ initialData: '<p>Before</p>', image: { upload: { adapter } } },
			[Paragraph, Image, Undo],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		await editor.execute('uploadImage', {
			file: new File(['png'], 'dropped.png', { type: 'image/png' }),
			previewSrc: PNG,
		});
		expect(editor.getData()).toContain('/uploads/dropped.png');

		editor.execute('undo');

		expect(editor.getData()).toBe('<p>Before</p>');
		expect(editor.getData()).not.toContain(PNG);
		await editor.destroy();
	});
});
