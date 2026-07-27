// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	formatWidthFromPixels,
	mergeStyle,
	normalizeMediaEmbedWidth,
	nudgeWidth,
	parseStyle,
	parseWidthPx,
	readMediaEmbedWidthFromViewElement,
} from '../src/mediaembedresizestyle.js';

describe('media embed resize style helpers', () => {
	it('parses and merges inline styles without emitting empty declarations', () => {
		expect([...parseStyle('color:red; width: 12px; ; invalid').entries()]).toEqual([
			['color', 'red'],
			['width', '12px'],
		]);
		expect(mergeStyle('color:red;width:12px', { width: null, margin: '0 auto' })).toBe('color:red;margin:0 auto');
	});

	it('normalizes only px and percent width values', () => {
		expect(normalizeMediaEmbedWidth(' 42PX ')).toBe('42px');
		expect(normalizeMediaEmbedWidth('55.5%')).toBe('55.5%');
		expect(normalizeMediaEmbedWidth('calc(100% - 1px)')).toBeNull();
		expect(parseWidthPx('55%', 300)).toBe(300);
	});

	it('formats and nudges widths with configured bounds', () => {
		expect(formatWidthFromPixels(100, { unit: 'px', minWidthPx: 160, minWidthPercent: 10 }, 800)).toBe('160px');
		expect(formatWidthFromPixels(240, { unit: '%', minWidthPx: 160, minWidthPercent: 10 }, 800)).toBe('30%');
		expect(
			nudgeWidth(
				'30%',
				1,
				{ unit: '%', stepPx: 10, stepPercent: 2, minWidthPx: 160, minWidthPercent: 10 },
				240,
				800,
			),
		).toBe('32%');
	});

	it('reads width from width attribute before style', () => {
		const element = {
			getAttribute(name: string): string | undefined {
				if (name === 'width') return '320px';
				if (name === 'style') return 'width:500px';
				return undefined;
			},
		};
		expect(readMediaEmbedWidthFromViewElement(element)).toBe('320px');
	});
});
