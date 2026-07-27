// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { MEDIA_EMBED_COMMAND, MediaEmbedEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 25655 / tinymce#2910 YouTube embed query parameters', () => {
	it('preserves the YouTube rel=0 query parameter when inserting an embed URL', async () => {
		const editor = await TestEditor.create({}, [MediaEmbedEditing]);
		editor.setData('<p>Intro</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(MEDIA_EMBED_COMMAND, { url: 'https://www.youtube.com/embed/b7XnlhIDz1U?rel=0' });

		expect(editor.getData()).toContain('src="https://www.youtube.com/embed/b7XnlhIDz1U?rel=0"');
		await editor.destroy();
	});
});
