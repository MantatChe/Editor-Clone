// SPDX-License-Identifier: MIT

import { Locale } from '@editor-clone/utils';
import { describe, expect, it } from 'vitest';
import { createUiLanguageConfig } from '../src/index.js';

describe('reverse row 29550 / German undo-redo labels', () => {
	it('localizes undo and redo labels used by toolbar tooltips', () => {
		const locale = new Locale(createUiLanguageConfig('de'));

		expect(locale.t('Undo')).toBe('Rückgängig');
		expect(locale.t('Redo')).toBe('Wiederholen');
	});
});
