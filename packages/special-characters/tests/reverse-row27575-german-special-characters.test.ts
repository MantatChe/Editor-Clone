// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { SPECIAL_CHARACTERS_COMMAND, SpecialCharacters } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 27575 / tinymce#5074 German special characters label', () => {
	it('localizes the default Special characters toolbar/dialog label to German', async () => {
		const editor = await TestEditor.create(
			{ language: createUiLanguageConfig('de') },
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

		const button = dialog.element!.querySelector<HTMLButtonElement>('button')!;
		const heading = dialog.element!.querySelector<HTMLElement>('.ck-special-characters-dialog__heading')!;

		expect(button.getAttribute('aria-label')).toBe('Sonderzeichen');
		expect(button.textContent).toContain('Sonderzeichen');
		expect(heading.textContent).toBe('Sonderzeichen');

		dialog.destroy();
		await editor.destroy();
	});
});
