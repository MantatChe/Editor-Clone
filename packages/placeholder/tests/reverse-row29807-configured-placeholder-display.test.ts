// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { view } from '@editor-clone/engine';
import {
	PLACEHOLDER_CLASS,
	PLACEHOLDER_EMPTY_ATTRIBUTE,
	PLACEHOLDER_STYLE_ID,
	PLACEHOLDER_VIEW_ATTRIBUTE,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse exact row 29807 — configured placeholder display', () => {
	it('renders configured text in the empty editable without serializing it as content', async () => {
		const editor = await TestEditor.create({
			initialData: '<p></p>',
			placeholder: 'Type here',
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
			expect(paragraph?.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Type here');
			expect(paragraph?.getAttribute('aria-placeholder')).toBe('Type here');
			expect(paragraph?.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBe('true');
			expect(paragraph?.classList.contains(PLACEHOLDER_CLASS)).toBe(true);

			const css = document.getElementById(PLACEHOLDER_STYLE_ID)?.textContent ?? '';
			expect(css).toContain(`content: attr(${PLACEHOLDER_VIEW_ATTRIBUTE})`);
			expect(css).toContain('pointer-events: none');
			expect(editor.getData()).toBe('<p></p>');
		} finally {
			domRoot.remove();
			await editor.destroy();
		}
	});
});
