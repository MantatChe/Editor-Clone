// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import LinkDialogView from '../src/linkdialogview.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 28451 / tinymce#6592 link UI localization', () => {
	it('translates link dialog labels, placeholders, and actions through the editor locale', async () => {
		const editor = await TestEditor.create({
			language: {
				uiLanguage: 'fi',
				translations: {
					Link: 'Linkki',
					'Link toolbar': 'Linkkityökalupalkki',
					URL: 'Osoite',
					'Link URL': 'Linkin osoite',
					Bookmark: 'Kirjanmerkki',
					'Link bookmark': 'Linkin kirjanmerkki',
					Apply: 'Käytä',
					'Apply link': 'Käytä linkkiä',
					Unlink: 'Poista linkki',
					'Open in new tab': 'Avaa uudessa välilehdessä',
					'https://example.com or #bookmark': 'https://example.fi tai #kirjanmerkki',
				},
			},
		});
		const dialog = editor.ui.componentFactory.create('link') as LinkDialogView;
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.open(['kohta']);

		try {
			const panel = dialog.element!.querySelector<HTMLElement>('.ck-link-dialog__panel')!;
			expect(dialog.element!.querySelector('button')?.getAttribute('aria-label')).toBe('Linkki');
			expect(panel.getAttribute('aria-label')).toBe('Linkkityökalupalkki');
			expect([...panel.querySelectorAll('label')].map(label => label.textContent)).toEqual([
				'Osoite',
				'Kirjanmerkki',
				'Avaa uudessa välilehdessä',
			]);
			expect(panel.querySelector('input')?.getAttribute('aria-label')).toBe('Linkin osoite');
			expect(panel.querySelector('input')?.getAttribute('placeholder')).toBe('https://example.fi tai #kirjanmerkki');
			expect(panel.querySelector('select')?.getAttribute('aria-label')).toBe('Linkin kirjanmerkki');
			expect([...panel.querySelectorAll('button')].map(button => button.getAttribute('aria-label'))).toEqual([
				'Käytä linkkiä',
				'Poista linkki',
			]);
		} finally {
			dialog.destroy();
			await editor.destroy();
		}
	});
});
