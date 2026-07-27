// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { TestEditor } from './_helpers.js';

describe('reverse row 28452 / tinymce#6593 table UI localization', () => {
	it('translates table form dialog labels, aria labels, options, placeholders, and apply action', async () => {
		const editor = await TestEditor.create({
			language: {
				uiLanguage: 'fi',
				translations: {
					'Table properties': 'Taulukon ominaisuudet',
					Apply: 'Käytä',
					'Apply table properties': 'Käytä taulukon ominaisuuksia',
					Width: 'Leveys',
					'Table width': 'Taulukon leveys',
					'100%, 480px, blank clears': '100 %, 480 px, tyhjä tyhjentää',
					Border: 'Reuna',
					'Table border': 'Taulukon reuna',
					'1px solid #999, blank clears': '1px solid #999, tyhjä tyhjentää',
					Alignment: 'Tasaus',
					'Table alignment': 'Taulukon tasaus',
					Default: 'Oletus',
					Left: 'Vasen',
					Center: 'Keskitetty',
					Right: 'Oikea',
					Caption: 'Kuvateksti',
					'Caption side': 'Kuvatekstin sijainti',
					Top: 'Ylhäällä',
					Bottom: 'Alhaalla',
				},
			},
		});
		const dialog = editor.ui.componentFactory.create('tableProperties') as unknown as { element: HTMLElement | null; render(): void; open(): void; destroy(): void; set(name: string, value: unknown): void };
		dialog.render();
		dialog.set('isEnabled', true);
		dialog.open();

		try {
			const host = dialog.element!;
			const panel = host.querySelector<HTMLElement>('[role="dialog"]')!;
			expect(host.getAttribute('aria-label')).toBe('Taulukon ominaisuudet');
			expect(host.querySelector('button')?.getAttribute('aria-label')).toBe('Taulukon ominaisuudet');
			expect(panel.getAttribute('aria-label')).toBe('Taulukon ominaisuudet');
			expect([...panel.querySelectorAll('label')].map(label => label.textContent)).toEqual([
				'Leveys',
				'Reuna',
				'Tasaus',
				'Kuvateksti',
			]);
			expect(panel.querySelector<HTMLInputElement>('input[aria-label="Taulukon leveys"]')?.placeholder).toBe(
				'100 %, 480 px, tyhjä tyhjentää',
			);
			expect(panel.querySelector<HTMLInputElement>('input[aria-label="Taulukon reuna"]')?.placeholder).toBe(
				'1px solid #999, tyhjä tyhjentää',
			);
			expect([...panel.querySelectorAll('select[aria-label="Taulukon tasaus"] option')].map(option => option.textContent)).toEqual([
				'Oletus',
				'Vasen',
				'Keskitetty',
				'Oikea',
			]);
			expect(panel.querySelector('button')?.textContent).toBe('Käytä');
			expect(panel.querySelector('button')?.getAttribute('aria-label')).toBe('Käytä taulukon ominaisuuksia');
		} finally {
			dialog.destroy();
			await editor.destroy();
		}
	});
});
