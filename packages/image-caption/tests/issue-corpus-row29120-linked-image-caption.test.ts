import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Image, ImageLink } from '@editor-clone/image';
import { LINK_HREF } from '@editor-clone/link';
import { ImageCaption } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus row 29120 / tinymce#8136', () => {
	it('keeps an image link when a caption is added', async () => {
		const editor = await TestEditor.create({}, [Image, ImageCaption, ImageLink]);
		editor.setData(`<figure class="image"><a href="https://domain.com"><img src="${PNG}" alt=""></a></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));

		editor.execute('toggleImageCaption', { text: 'Caption' });

		expect(image.getAttribute(LINK_HREF)).toBe('https://domain.com');
		expect(editor.getData()).toContain('<figcaption>Caption</figcaption>');
		expect(editor.getData()).toContain('href="https://domain.com"');
		await editor.destroy();
	});
});
