// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { normalizeLinkHref } from '../src/index.js';

describe('issue corpus row 25029 / tinymce#2252', () => {
	it('normalizes uppercase WWW URLs as web links', () => {
		expect(normalizeLinkHref('WWW.TEST.COM')).toBe('https://WWW.TEST.COM');
	});
});
