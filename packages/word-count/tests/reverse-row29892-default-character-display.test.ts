// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse exact row 29892 / tinymce#10120', () => {
	it('can make character count the default status display', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>日本語テキスト</p>',
			wordCount: {
				defaultDisplay: 'characters',
			},
		});
		const view = editor.ui.componentFactory.create('wordCount');
		view.render();

		expect(view.element!.textContent).toContain('Characters: 7');
		expect(view.element!.textContent).not.toContain('Words:');
		expect(view.element!.textContent).not.toContain('Paragraphs:');
		expect(view.element!.getAttribute('aria-label')).toBe('Characters: 7');

		await editor.destroy();
	});
});
