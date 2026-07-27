// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { getDefaultUiTranslations } from '../src/i18n/catalogs.js';

describe('reverse rows 23877/23870 German UI labels', () => {
	it('row 23877 / tinymce#1089 localizes basic toolbar button labels in the default German catalog', () => {
		const de = getDefaultUiTranslations('de');

		expect(de.Bold).toBe('Fett');
		expect(de.Italic).toBe('Kursiv');
		expect(de.Underline).toBe('Unterstrichen');
		expect(de.Strikethrough).toBe('Durchgestrichen');
		expect(de.Subscript).toBe('Tiefgestellt');
		expect(de.Superscript).toBe('Hochgestellt');
	});

	it('row 23870 / tinymce#1101 localizes font dropdown labels in the default German catalog', () => {
		const de = getDefaultUiTranslations('de');

		expect(de['Font size']).toBe('Schriftgröße');
		expect(de['Font family']).toBe('Schriftart');
		expect(de['Font color']).toBe('Schriftfarbe');
		expect(de['Font background color']).toBe('Schrifthintergrundfarbe');
	});
});
