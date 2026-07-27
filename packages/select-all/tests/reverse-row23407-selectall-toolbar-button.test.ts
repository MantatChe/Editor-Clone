// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ClassicEditor } from '../../classic-editor/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { SelectAll } from '../src/index.js';

describe('reverse row 23407 / tinymce#634 select-all toolbar button', () => {
	it('registers a visible selectAll toolbar button with an icon and command wiring', async () => {
		const editor = await ClassicEditor.create('<p>alpha</p><p>beta</p>', {
			plugins: [Paragraph, SelectAll],
			toolbar: { items: [] },
		});

		try {
			expect(editor.ui.componentFactory.has('selectAll')).toBe(true);
			const button = editor.ui.componentFactory.create('selectAll');
			button.render();
			document.body.appendChild(button.element!);

			expect(button.element?.getAttribute('aria-label')).toContain('Select all');
			expect(button.element?.querySelector('.ck-icon svg')).not.toBeNull();

			button.element!.click();
			expect(editor.model.selection.containsEntireContent(editor.model.getRoot('main')!)).toBe(true);

			button.destroy();
		} finally {
			await editor.destroy();
		}
	});
});
