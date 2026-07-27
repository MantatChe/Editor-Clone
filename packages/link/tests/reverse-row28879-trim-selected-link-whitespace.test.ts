// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 28879 / tinymce#7475', () => {
	it('does not include leading or trailing spaces when creating a link from a selected word', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Some sample text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 4), writer.createPositionAt(paragraph, 12)),
			);
		});

		editor.execute('link', { href: 'https://example.com' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p>Some <a href="https://example.com" target="_blank" rel="noopener noreferrer">sample</a> text</p>',
		);
		await editor.destroy();
	});
});
