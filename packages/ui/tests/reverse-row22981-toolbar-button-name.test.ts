// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ButtonView, ToolbarView } from '../src/index.js';

describe('reverse row 22981 / slab/quill#4223 toolbar button form-field names', () => {
	it('gives generated toolbar buttons a stable name attribute', () => {
		const button = new ButtonView();
		button.set({ label: 'Bold' });

		const toolbar = new ToolbarView();
		toolbar.setItems([button]);
		toolbar.render();

		const renderedButton = toolbar.element!.querySelector<HTMLButtonElement>('button.ck-toolbar__item')!;
		expect(renderedButton.getAttribute('type')).toBe('button');
		expect(renderedButton.getAttribute('name')).toBe('editor-clone-button-bold');
		expect(
			toolbar.element!.querySelector<HTMLButtonElement>('button.ck-toolbar__overflow-button')?.getAttribute('name'),
		).toBe('editor-clone-button-more-actions');

		toolbar.destroy();
	});
});
