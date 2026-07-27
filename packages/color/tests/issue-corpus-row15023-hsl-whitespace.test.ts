// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { normalizeCssColor } from '../src/index.js';

describe('issue corpus row 15023 / reference-editor#17386', () => {
	it('canonicalizes picker HSL whitespace to the same format as presets', () => {
		expect(normalizeCssColor('hsl( 207, 83%, 32% )')).toBe('hsl(207, 83%, 32%)');
		expect(normalizeCssColor('hsl(207, 83%, 32%)')).toBe('hsl(207, 83%, 32%)');
		expect(normalizeCssColor('hsla( 207, 83%, 32%, 0.5 )')).toBe('hsla(207, 83%, 32%, 0.5)');
	});
});
