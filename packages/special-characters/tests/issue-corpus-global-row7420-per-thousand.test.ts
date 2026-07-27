// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import SpecialCharactersDialogView from '../src/specialcharactersdialogview.js';

describe('issue corpus global row 7420 / reference-editor#5987', () => {
	it('does not clip the per-thousand character in a grid button', () => {
		const dialog = new SpecialCharactersDialogView(undefined);
		dialog.setCharacterSets([
			{ id: 'text', title: 'Text', characters: ['‰', '‱'] },
		]);
		dialog.render();

		const buttons = [...(dialog.element?.querySelectorAll<HTMLButtonElement>(
			'.ck-special-characters-dialog__grid button',
		) ?? [])];
		const perThousand = buttons.find(button => button.textContent === '‱');
		expect(perThousand).toBeDefined();
		expect(perThousand?.style.minWidth).toBe('2rem');
		expect(perThousand?.style.boxSizing).toBe('border-box');
		expect(perThousand?.style.overflow).toBe('visible');
		expect(perThousand?.style.whiteSpace).toBe('nowrap');

		dialog.destroy();
	});
});
