// SPDX-License-Identifier: MIT
// Property fuzz for image width helpers — boundary inputs must never throw.

import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { formatWidthFromPixels, normalizeImageWidth, nudgeWidth, parseWidthPx } from '../src/imageresizestyle.js';

describe('ImageResize style fuzz', () => {
	it('normalizeImageWidth never throws; returns null or canonical px/% token', () => {
		fc.assert(
			fc.property(fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.constant(undefined)), value => {
				let result: string | null = null;
				expect(() => {
					result = normalizeImageWidth(value);
				}).not.toThrow();
				if (result! !== null) {
					expect(result).toMatch(/^\d+(?:\.\d+)?(px|%)$/);
				}
			}),
			{ numRuns: 500 },
		);
	});

	it('parseWidthPx falls back safely for garbage', () => {
		fc.assert(
			fc.property(fc.string(), fc.integer({ min: 1, max: 2000 }), (value, fallback) => {
				const px = parseWidthPx(value, fallback);
				expect(Number.isFinite(px)).toBe(true);
				expect(px).toBeGreaterThan(0);
			}),
			{ numRuns: 300 },
		);
	});

	it('nudgeWidth preserves unit kind (px stays px, % stays %)', () => {
		const pxConfig = { unit: 'px' as const, stepPx: 5, stepPercent: 2, minWidthPx: 20, minWidthPercent: 2 };
		const pctConfig = { unit: '%' as const, stepPx: 5, stepPercent: 2, minWidthPx: 20, minWidthPercent: 2 };

		fc.assert(
			fc.property(fc.integer({ min: -20, max: 20 }), fc.integer({ min: 50, max: 500 }), (delta, basePx) => {
				const pxResult = nudgeWidth(`${basePx}px`, delta, pxConfig, basePx, 800);
				expect(pxResult.endsWith('px')).toBe(true);

				const pctResult = nudgeWidth('40%', delta, pctConfig, basePx, 800);
				expect(pctResult.endsWith('%')).toBe(true);
			}),
			{ numRuns: 200 },
		);
	});

	it('formatWidthFromPixels respects minWidthPx', () => {
		fc.assert(
			fc.property(fc.integer({ min: -1000, max: 5000 }), px => {
				const out = formatWidthFromPixels(px, { unit: 'px', minWidthPx: 20, minWidthPercent: 2 }, 800);
				const num = Number.parseFloat(out);
				expect(num).toBeGreaterThanOrEqual(20);
			}),
			{ numRuns: 200 },
		);
	});
});
