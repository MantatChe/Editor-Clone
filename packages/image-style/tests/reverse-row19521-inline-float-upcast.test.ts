// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { IMAGE_INLINE, Image } from '@editor-clone/image';
import { Paragraph } from '@editor-clone/paragraph';
import { IMAGE_STYLE, ImageStyle } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('reverse row 19521 / reference-editor#19521', () => {
	it('maps inline image float styles to the configured image style', async () => {
		const editor = await TestEditor.create(
			{
				image: {
					styles: [
						{ name: 'float-right', title: 'Right-aligned', className: 'image-style-align-right', modelElements: [IMAGE_INLINE] },
					],
				},
			},
			[Paragraph, Image, ImageStyle],
		);
		editor.setData(`<p><img src="${PNG}" style="float:right;width:75px;height:75px" alt="foo">Text</p>`);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = paragraph.getChild(0) as model.Element;
		expect(inline.name).toBe(IMAGE_INLINE);
		expect(inline.getAttribute(IMAGE_STYLE)).toBe('float-right');
		await editor.destroy();
	});
});
