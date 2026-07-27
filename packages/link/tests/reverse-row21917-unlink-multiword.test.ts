// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 21917 / slab/quill#2812 unlink selected word in multi-word link', () => {
	it('removes the whole contiguous link when unlinking a word inside that link', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://example.com">Visit My Site</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 8)));
		});

		editor.execute('unlink');

		expect(editor.getData()).toBe('<p>Visit My Site</p>');
		await editor.destroy();
	});
});
