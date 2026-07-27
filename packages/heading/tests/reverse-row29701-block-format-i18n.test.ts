// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { TestEditor } from './_helpers.js';

describe('reverse row 29701 / tinymce#9598 block-format i18n', () => {
	it('trims documented custom block titles before translating every German dropdown option', async () => {
		const editor = await TestEditor.create({
			language: createUiLanguageConfig('de'),
			heading: {
				options: [
					{ model: 'paragraph', view: 'p', title: ' Paragraph ' },
					{ model: 'heading1', view: 'h1', title: ' Heading 1 ' },
					{ model: 'heading2', view: 'h2', title: ' Heading 2 ' },
					{ model: 'heading3', view: 'h3', title: ' Heading 3 ' },
					{ model: 'heading4', view: 'h4', title: ' Heading 4 ' },
					{ model: 'heading5', view: 'h5', title: ' Heading 5 ' },
					{ model: 'heading6', view: 'h6', title: ' Heading 6 ' },
				],
			},
		});
		const dropdown = editor.ui.componentFactory.create('heading');
		dropdown.render();

		const options = [...(dropdown.element?.querySelectorAll('option') ?? [])].map(option => option.textContent);
		expect(options).toEqual([
			'Absatz',
			'Überschrift 1',
			'Überschrift 2',
			'Überschrift 3',
			'Überschrift 4',
			'Überschrift 5',
			'Überschrift 6',
		]);
		expect(options.join(' ')).not.toContain('Heading');

		await editor.destroy();
	});
});
