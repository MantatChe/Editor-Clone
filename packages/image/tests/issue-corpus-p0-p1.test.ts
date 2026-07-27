// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Link } from '@editor-clone/link';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';
import { Image, IMAGE_BLOCK, type ImageUploadAdapterFactory } from '../src/index.js';


const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus P0/P1 image regressions', () => {
	it('row 5640 preserves the authored space before an image in paragraph data', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>Foo Bar: <img src="${PNG}" alt=""></p>`);

		expect(editor.getData()).toBe(`<p>Foo Bar: <img src="${PNG}" alt=""></p>`);
		expect(editor.getData()).toContain('Foo Bar: <img');
		await editor.destroy();
	});

	it('does not crash when setData(getData()) runs while an image upload is pending (row 10551 / reference-editor#10486)', async () => {
		let release!: () => void;
		const adapter: ImageUploadAdapterFactory = () => ({
			async upload() {
				await new Promise<void>(resolve => {
					release = resolve;
				});
				return { src: '/uploads/final.png' };
			},
		});
		const editor = await TestEditor.create({ image: { upload: { adapter } } });
		const file = new File(['png'], 'pending.png', { type: 'image/png' });

		const pending = editor.execute('uploadImage', { file, previewSrc: PNG }) as Promise<unknown>;
		await Promise.resolve();
		const roundTripData = editor.getData();
		expect(() => editor.setData(roundTripData)).not.toThrow();
		release();
		await expect(pending).resolves.toMatchObject({ src: '/uploads/final.png' });
		expect(editor.getData()).toBe(roundTripData);
		await editor.destroy();
	});

	it('does not throw when the link UI is opened with an unlinked image selected (row 14865 / reference-editor#17087)', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Link, Image]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		expect(() => {
			const linkDialog = editor.ui.componentFactory.create('link') as unknown as {
				render(): void;
				open(): void;
				destroy(): void;
				readonly element?: HTMLElement | null;
			};
			linkDialog.render();
			document.body.appendChild(linkDialog.element!);
			linkDialog.open();
			linkDialog.destroy();
		}).not.toThrow();
		await editor.destroy();
	});
});
