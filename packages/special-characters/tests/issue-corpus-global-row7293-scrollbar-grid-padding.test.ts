// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import SpecialCharactersDialogView from '../src/specialcharactersdialogview.js';

describe('issue corpus global row 7293 / reference-editor#5831', () => {
	it('reserves space around the character grid when the panel scrolls', () => {
		const dialog = new SpecialCharactersDialogView(undefined);
		dialog.setCharacterSets([
			{
				id: 'symbols',
				title: 'Symbols',
				characters: Array.from({ length: 80 }, (_, index) => String.fromCharCode(0x2500 + index)),
			},
		]);
		dialog.render();

		const panel = dialog.element?.querySelector<HTMLElement>('.ck-special-characters-dialog__panel');
		const grid = dialog.element?.querySelector<HTMLElement>('.ck-special-characters-dialog__grid');
		expect(panel?.style.boxSizing).toBe('border-box');
		expect(grid?.style.paddingRight).toBe('0.25rem');
		expect(grid?.style.paddingBottom).toBe('0.25rem');

		dialog.destroy();
	});
});
