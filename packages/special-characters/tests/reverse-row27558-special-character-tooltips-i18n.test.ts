// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { SPECIAL_CHARACTERS_COMMAND, SpecialCharacters } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 27558 / tinymce#5055 special characters i18n', () => {
	it('localizes special-character picker labels and tile tooltips with the active UI catalog', async () => {
		const editor = await TestEditor.create(
			{
				language: createUiLanguageConfig('de'),
				specialCharacters: {
					sets: [{ id: 'currency', title: 'Currency', characters: ['€'] }],
				},
			},
			[Paragraph, Typing, SpecialCharacters],
		);
		const dialog = editor.ui.componentFactory.create(SPECIAL_CHARACTERS_COMMAND) as unknown as {
			render(): void;
			open(): void;
			destroy(): void;
			readonly element?: HTMLElement | null;
		};
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.open();

		const categoryLabel = dialog.element!.querySelector<HTMLLabelElement>('label')!;
		const categorySelect = dialog.element!.querySelector<HTMLSelectElement>('select')!;
		const tile = dialog.element!.querySelector<HTMLButtonElement>('.ck-special-characters-dialog__grid button')!;
		const preview = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__character-label')!;

		expect(categoryLabel.textContent).toBe('Kategorie');
		expect(categorySelect.getAttribute('aria-label')).toBe('Sonderzeichenkategorie');
		expect(tile.getAttribute('aria-label')).toBe('€ einfügen');
		tile.focus();
		expect(preview.textContent).toBe('Zeichen: €');

		dialog.destroy();
		await editor.destroy();
	});
});
