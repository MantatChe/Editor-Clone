// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { FontSizeUI, ParagraphEditing, TestEditor } from './_helpers.js';

describe('reverse row 27270 / tinymce#4741 font-size option whitespace', () => {
	it('trims unintended spaces from string font-size option labels and values', async () => {
		const editor = await TestEditor.create(
			{ font: { size: { options: [' 10px ', '\t12px\n'] } } },
			[ParagraphEditing, FontSizeUI],
		);
		const dropdown = editor.ui.componentFactory.create('fontSize');
		dropdown.render();
		const options = [...dropdown.element!.querySelectorAll<HTMLOptionElement>('option')].map(option => ({
			value: option.value,
			label: option.textContent,
		}));

		expect(options).toEqual([
			{ value: '', label: 'Default' },
			{ value: '10px', label: '10px' },
			{ value: '12px', label: '12px' },
		]);
		await editor.destroy();
	});
});
