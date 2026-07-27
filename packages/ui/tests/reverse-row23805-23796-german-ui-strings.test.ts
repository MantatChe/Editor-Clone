// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { getDefaultUiTranslations } from '../src/i18n/catalogs.js';

describe('reverse rows 23805/23796 German UI strings', () => {
	it('localizes German formatting, font, paste/image, and list labels without English fallbacks', () => {
		const de = getDefaultUiTranslations('de');

		expect(de.Bold).toBe('Fett');
		expect(de.Italic).toBe('Kursiv');
		expect(de['Remove format']).toBe('Formatierung entfernen');
		expect(de['Remove formatting']).toBe('Formatierung entfernen');
		expect(de['Font family']).toBe('Schriftart');
		expect(de['Font size']).toBe('Schriftgröße');
		expect(de['Plain text']).toBe('Nur Text');
		expect(de['Image alt text']).toBe('Alternativtext für Bild');
		expect(de['Insert image']).toBe('Bild einfügen');
		expect(de['Bulleted list']).toBe('Aufzählungsliste');
		expect(de['Numbered list']).toBe('Nummerierte Liste');
	});
});
