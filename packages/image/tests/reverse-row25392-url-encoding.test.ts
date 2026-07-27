// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 25392 / tinymce#2614 image URL encoding', () => {
	it('percent-encodes angle brackets in inserted image URLs instead of serializing them as HTML entities', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('insertImage', { src: '/image&>.jpg', alt: '' });

		const data = editor.getData();
		expect(data).toContain('src="/image&amp;%3E.jpg"');
		expect(data).not.toContain('&gt;.jpg');
		await editor.destroy();
	});
});
