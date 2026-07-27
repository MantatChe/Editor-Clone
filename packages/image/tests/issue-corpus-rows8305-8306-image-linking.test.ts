// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LINK_HREF } from '@editor-clone/link';
import { IMAGE_BLOCK } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('issue corpus rows 8305-8306 / reference-editor#7330-7331', () => {
	it('supports linking a block image and exposes the image link UI', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('linkImage')).toBe(true);
		editor.setData(`<figure class="image"><img src="${PNG}" alt="pixel"></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		editor.execute('linkImage', { href: 'https://example.test/image' });

		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(LINK_HREF)).toBe('https://example.test/image');
		expect(editor.getData()).toContain('<a href="https://example.test/image">');
		await editor.destroy();
	});
});
