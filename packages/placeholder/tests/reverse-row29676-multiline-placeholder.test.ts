// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { view } from '@editor-clone/engine';
import { PLACEHOLDER_EMPTY_ATTRIBUTE, PLACEHOLDER_STYLE_ID, PLACEHOLDER_VIEW_ATTRIBUTE } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 29676 / tinymce#9529 multiline placeholder', () => {
	it('preserves configured line breaks in the editing-only placeholder presentation', async () => {
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			placeholder: 'First line\nSecond line',
		});
		const domRoot = document.createElement('div');
		document.body.append(domRoot);
		const domConverter = new view.DomConverter(editor.editing.view);
		const renderer = new view.Renderer(domConverter, editor.editing.view);
		editor.editing.view.attachRenderer(renderer);
		renderer.attachTo(domRoot);

		try {
			editor.editing.forceRender();

			const paragraph = domRoot.querySelector('p');
			const css = document.getElementById(PLACEHOLDER_STYLE_ID)?.textContent ?? '';
			expect(paragraph?.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('First line\nSecond line');
			expect(paragraph?.getAttribute('aria-placeholder')).toBe('First line\nSecond line');
			expect(paragraph?.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBe('true');
			expect(css).toContain('white-space: pre-wrap');
			expect(editor.getData()).toBe('<p></p>');
		} finally {
			domRoot.remove();
			await editor.destroy();
		}
	});
});
