// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { normalizeColor } from '../src/styleutils.js';

describe('table style utilities', () => {
	it('row 15023 / reference-editor#17386: canonicalizes function color whitespace for stable HSL/RGB comparisons', () => {
		expect(normalizeColor('HSL( 207, 83%, 32% )')).toBe('hsl(207,83%,32%)');
		expect(normalizeColor('hsla( 207deg , 83% , 32% , 0.5000 )')).toBe('hsla(207,83%,32%,0.5)');
		expect(normalizeColor('RGB( 255, 20, 30 )')).toBe('rgb(255,20,30)');
		expect(normalizeColor('rgba( 255 , 20 , 30 , 1 )')).toBe('rgba(255,20,30,1)');
	});
});
