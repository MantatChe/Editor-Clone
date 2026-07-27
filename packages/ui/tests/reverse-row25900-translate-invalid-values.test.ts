// SPDX-License-Identifier: MIT

import { Locale } from '../../utils/src/index.js';
import { describe, expect, it } from 'vitest';
import { translate } from '../src/index.js';

describe('reverse row 25900 / tinymce#3192 translate invalid values', () => {
	it('returns stable strings for nullish, boolean, numeric, and raw-object messages', () => {
		const locale = new Locale({ uiLanguage: 'en', contentLanguage: 'en' });
		const cases: Array<[unknown, string]> = [
			[undefined, ''],
			[null, ''],
			[0, '0'],
			[true, 'true'],
			[false, 'false'],
			[{}, ''],
			[{ raw: '' }, ''],
			[{ raw: false }, 'false'],
			[{ raw: undefined }, ''],
			[{ raw: null }, ''],
		];

		for (const [message, expected] of cases) {
			expect(translate(locale, message)).toBe(expected);
			expect(translate(undefined, message)).toBe(expected);
		}
	});
});
