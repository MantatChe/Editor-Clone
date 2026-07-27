// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { TestEditor } from './_helpers.js';

describe('reverse row 27572 / tinymce#5071 word count i18n', () => {
	it('renders character count labels through the German UI catalog instead of English fallbacks', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hallo Welt</p>',
			language: createUiLanguageConfig('de'),
		});
		const view = editor.ui.componentFactory.create('wordCount');
		view.render();

		expect(view.element?.textContent).toContain('Wörter: 2');
		expect(view.element?.textContent).toContain('Zeichen: 10');
		expect(view.element?.textContent).toContain('Absätze: 1');
		expect(view.element?.textContent).not.toContain('Characters:');
		expect(view.element?.getAttribute('aria-label')).toContain('Zeichen: 10');

		await editor.destroy();
	});
});
