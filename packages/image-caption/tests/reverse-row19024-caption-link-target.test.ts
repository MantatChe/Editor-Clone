// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Image } from '@editor-clone/image';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { ImageCaption } from '../src/index.js';
import { flushCommandRefresh, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue 19024 / captioned linked image target', () => {
	it('preserves the automatic link target when an image caption is present', async () => {
		const editor = await TestEditor.create(
			{ link: { addTargetToExternalLinks: true } },
			[Paragraph, Image, ImageCaption],
		);
		editor.setData(
			`<figure class="image"><a href="https://example.com/image"><img src="${PNG}" alt=""></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();
		editor.execute('toggleImageCaption', { text: 'Caption' });

		expect(editor.getData()).toContain('target="_blank"');
		expect(editor.getData()).toContain('rel="noopener noreferrer"');
		await editor.destroy();
	});
});
