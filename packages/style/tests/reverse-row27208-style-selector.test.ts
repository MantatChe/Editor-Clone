// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('reverse row 27208 / tinymce#4671 style selector enforcement', () => {
	it('removes paragraph-only style classes when the block is changed to a heading', async () => {
		const editor = await TestEditor.create({
			style: { definitions: [{ name: 'card-text', element: 'p', classes: 'card-text' }] },
		});
		editor.setData('<p>Card text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('style', { value: 'card-text' });
		expect(editor.getData()).toBe('<p class="card-text">Card text</p>');

		editor.execute('heading', { value: 'heading2' });

		expect(editor.getData()).toBe('<h2>Card text</h2>');
		await editor.destroy();
	});
});
