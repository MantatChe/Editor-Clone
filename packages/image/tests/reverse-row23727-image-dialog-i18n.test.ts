// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Locale } from '@editor-clone/utils';
import { createUiLanguageConfig } from '@editor-clone/ui';
import ImageInsertUrlDialogView from '../src/insertviaurl/imageinserturldialogview.js';

describe('reverse row 23727 / tinymce#954 image dialog i18n', () => {
	afterEach(() => {
		document.body.replaceChildren();
	});

	it('localizes image dialog labels in German instead of falling back to English', () => {
		const locale = new Locale(createUiLanguageConfig('de'));
		const dialog = new ImageInsertUrlDialogView(locale);
		dialog.set('isEnabled', true);
		dialog.render();
		document.body.appendChild(dialog.element!);

		const button = dialog.element!.querySelector<HTMLButtonElement>('button.ck-image-button')!;
		expect(button.getAttribute('aria-label')).toBe('Bild über URL einfügen');
		expect(button.textContent).toContain('Bild über URL einfügen');

		dialog.open();
		const labels = [...dialog.element!.querySelectorAll('label')].map(label => label.textContent);
		expect(labels).toEqual(['Bild-URL', 'Alternativtext']);
		const url = dialog.element!.querySelector<HTMLInputElement>('input[type="url"]')!;
		const alt = dialog.element!.querySelector<HTMLInputElement>('input[type="text"]')!;
		expect(url.getAttribute('aria-label')).toBe('Bild-URL');
		expect(alt.getAttribute('aria-label')).toBe('Alternativtext für Bild');
		expect(alt.placeholder).toBe('Optionale Beschreibung');
		const insert = [...dialog.element!.querySelectorAll<HTMLButtonElement>('button')].find(candidate => candidate !== button)!;
		expect(insert.textContent).toBe('Einfügen');
		expect(insert.getAttribute('aria-label')).toBe('Bild über URL einfügen');
	});
});
