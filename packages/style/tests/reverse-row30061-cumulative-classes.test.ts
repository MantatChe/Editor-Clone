// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HTML_CLASSES_ATTRIBUTE } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse worker row 30061 / tinymce#11159 cumulative style classes', () => {
	it('treats the most specific matching class definition as active and replaces subsets cleanly', async () => {
		const editor = await TestEditor.create({
			style: {
				definitions: [
					{ name: 'button', element: 'p', classes: ['button'] },
					{ name: 'button-secondary', element: 'p', classes: ['button', 'secondary'] },
					{ name: 'button-hollow', element: 'p', classes: ['button', 'hollow'] },
					{ name: 'button-hollow-secondary', element: 'p', classes: ['button', 'hollow', 'secondary'] },
				],
			},
		});
		try {
			editor.setData('<p>CTA</p>');
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

			editor.execute('style', { value: 'button-hollow-secondary' });
			editor.commands.get('style')?.refresh();

			expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('button hollow secondary');
			expect(editor.commands.get('style')?.value).toBe('button-hollow-secondary');

			editor.execute('style', { value: 'button' });

			expect(paragraph.getAttribute(HTML_CLASSES_ATTRIBUTE)).toBe('button');
			expect(editor.getData()).toBe('<p class="button">CTA</p>');
		} finally {
			await editor.destroy();
		}
	});
});
