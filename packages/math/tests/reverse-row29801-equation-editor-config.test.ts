// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { MATH_COMMAND } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 29801 / tinymce#9841 equation editor configuration', () => {
	it('safely accepts absent legacy configuration', async () => {
		const editor = await TestEditor.create({ equation_editor_config: undefined });
		expect(() => editor.ui.componentFactory.create(MATH_COMMAND).render()).not.toThrow();
		await editor.destroy();
	});

	it('normalizes legacy equation editor options into the local formula dialog', async () => {
		const editor = await TestEditor.create({
			equation_editor_config: {
				placeholder: '\\\\frac{a}{b}',
				default_display: 'block',
				button_label: 'Equation',
			},
		});
		const dialog = editor.ui.componentFactory.create(MATH_COMMAND);
		dialog.render();

		expect(dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="Equation"]')).toBeTruthy();
		expect(dialog.element?.querySelector<HTMLTextAreaElement>('textarea[aria-label="TeX source"]')?.placeholder).toBe(
			'\\\\frac{a}{b}',
		);
		expect(dialog.element?.querySelector<HTMLSelectElement>('select[aria-label="Formula display mode"]')?.value).toBe(
			'block',
		);
		await editor.destroy();
	});

	it('lets modern math.editor options override legacy aliases without unsafe property reads', async () => {
		const editor = await TestEditor.create({
			equation_editor_config: null,
			math: {
				editor: {
					placeholder: 'x+y',
					defaultDisplay: 'inline',
					buttonLabel: 'Formula',
				},
			},
		});
		const dialog = editor.ui.componentFactory.create(MATH_COMMAND);
		dialog.render();

		expect(dialog.element?.querySelector<HTMLButtonElement>('button[aria-label="Formula"]')).toBeTruthy();
		expect(dialog.element?.querySelector<HTMLTextAreaElement>('textarea[aria-label="TeX source"]')?.placeholder).toBe(
			'x+y',
		);
		await editor.destroy();
	});
});
