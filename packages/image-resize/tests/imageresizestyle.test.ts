// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { formatWidthFromPixels, mergeStyle, normalizeImageWidth, nudgeWidth } from '../src/imageresizestyle.js';

describe('ImageResize style helpers', () => {
	it('normalizes px and percent width tokens', () => {
		expect(normalizeImageWidth('120px')).toBe('120px');
		expect(normalizeImageWidth(' 33.5% ')).toBe('33.5%');
		expect(normalizeImageWidth('12em')).toBeNull();
	});

	it('formats percent widths from pixel drag geometry relative to container', () => {
		const width = formatWidthFromPixels(150, { unit: '%', minWidthPx: 20, minWidthPercent: 2 }, 300);
		expect(width).toBe('50%');
	});

	it('nudges percent widths by configured step', () => {
		const next = nudgeWidth(
			'40%',
			1,
			{ unit: '%', stepPx: 5, stepPercent: 2, minWidthPx: 20, minWidthPercent: 2 },
			80,
			200,
		);
		expect(next).toBe('42%');
	});

	it('merges width without leaking editing-only constraints into data style', () => {
		expect(mergeStyle('max-width:100%;height:auto', { width: '80px' })).toBe(
			'max-width:100%;height:auto;width:80px',
		);
		expect(mergeStyle('width:120px', { width: null })).toBe('');
	});

	it('empty merged style means remove attribute, not style=""', () => {
		expect(mergeStyle(undefined, { width: null })).toBe('');
	});
});
