// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Placeholder } from '../../placeholder/src/index.js';
import { MEDIA_EMBED_COMMAND, MEDIA_EMBED_MODEL, MediaEmbedEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7400 / reference-editor#5967', () => {
	it('replaces the placeholder paragraph when inserting a video embed', async () => {
		const editor = await TestEditor.create(
			{ placeholder: 'Type here' },
			[Paragraph, Placeholder, MediaEmbedEditing],
		);
		try {
			editor.setData('<p></p>');
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(root.getChild(0)!, 0)));
			editor.execute(MEDIA_EMBED_COMMAND, { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });

			expect(root.childCount).toBe(1);
			expect((root.getChild(0) as model.Element).name).toBe(MEDIA_EMBED_MODEL);
			expect(editor.getData()).not.toContain('<p></p>');
		} finally {
			await editor.destroy();
		}
	});
});
