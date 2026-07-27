// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Locale } from '../src/index.js';

describe('Locale', () => {
	it('supports positional placeholders, named placeholders, and compact plural branches', () => {
		const locale = new Locale({
			uiLanguage: 'en',
			contentLanguage: 'en',
			translations: {
				'Upload %0': 'Upload %0',
				'Hello {name}': 'Hello {name}',
				'Files %count': '%count=no files|one file|# files',
			},
		});

		expect(locale.t('Upload %0', ['image.png'])).toBe('Upload image.png');
		expect(locale.t('Hello {name}', { name: 'Ada' })).toBe('Hello Ada');
		expect(locale.t('Files %count', { count: 0 })).toBe('no files');
		expect(locale.t('Files %count', { count: 1 })).toBe('one file');
		expect(locale.t('Files %count', { count: 7 })).toBe('7 files');
	});

	it('row 25900 / tinymce#3192: coerces invalid translation messages to stable strings', () => {
		const locale = new Locale({ uiLanguage: 'en', contentLanguage: 'en' });

		expect(locale.t(undefined)).toBe('');
		expect(locale.t(null)).toBe('');
		expect(locale.t(0)).toBe('0');
		expect(locale.t(true)).toBe('true');
		expect(locale.t(false)).toBe('false');
		expect(locale.t({})).toBe('');
		expect(locale.t({ raw: '' })).toBe('');
		expect(locale.t({ raw: false })).toBe('false');
		expect(locale.t({ raw: undefined })).toBe('');
		expect(locale.t({ raw: null })).toBe('');
		expect(locale.t(['Upload %0', 'image.png'])).toBe('Upload image.png');
	});
});
