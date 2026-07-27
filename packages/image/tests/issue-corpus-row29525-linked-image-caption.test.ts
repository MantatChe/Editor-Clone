import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ImageCaption } from '../../image-caption/src/index.js';
import { Image } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus row 29525 / tinymce#9155', () => {
	it('does not nest a second image figure when a linked image has a caption', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Image, ImageCaption]);
		editor.setData(
			`<figure class="image"><a href="https://domain.com"><img src="${PNG}" alt=""></a><figcaption>Caption</figcaption></figure>`,
		);

		expect(editor.getData()).toBe(
			`<figure class="image"><a href="https://domain.com"><img src="${PNG}" alt=""></a><figcaption>Caption</figcaption></figure>`,
		);
		expect(editor.getData()).not.toContain('<a href="https://domain.com"><figure');

		await editor.destroy();
	});
});
