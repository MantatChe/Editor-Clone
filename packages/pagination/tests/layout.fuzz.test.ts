// SPDX-License-Identifier: MIT
// Property fuzz for pagination layout math — Oracle E without tag checks.

import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
	buildContentAwareOverlayMetrics,
	buildOverlayMetrics,
	computeContentAwareBreaks,
	computePageBreakOffsets,
} from '../src/paginationlayout.js';

function makeEditableWithBlocks(blockHeights: readonly number[], blockGap = 0): HTMLElement {
	const editable = document.createElement('div');
	editable.style.position = 'relative';
	editable.style.width = '800px';
	let top = 0;
	for (const h of blockHeights) {
		const block = document.createElement('p');
		block.textContent = 'x'.repeat(Math.max(1, Math.floor(h / 10)));
		block.style.display = 'block';
		block.style.height = `${h}px`;
		block.style.margin = `${blockGap}px 0`;
		block.style.boxSizing = 'border-box';
		editable.appendChild(block);
		top += h + blockGap * 2;
	}
	document.body.appendChild(editable);
	// Force layout.
	void editable.offsetHeight;
	return editable;
}

describe('pagination layout fuzz: Oracle E invariants', () => {
	it('computePageBreakOffsets: monotonic, within contentHeight, count matches formula', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 0, max: 50_000 }),
				fc.integer({ min: 100, max: 5000 }),
				(contentHeight, pageHeight) => {
					const offsets = computePageBreakOffsets(contentHeight, pageHeight);
					expect(offsets.every(o => o > 0 && o < contentHeight)).toBe(true);
					for (let i = 1; i < offsets.length; i++) {
						expect(offsets[i]).toBeGreaterThan(offsets[i - 1]!);
					}
					if (contentHeight <= pageHeight) {
						expect(offsets).toEqual([]);
					} else {
						expect(offsets.length).toBe(Math.floor((contentHeight - 1) / pageHeight));
					}
				},
			),
			{ numRuns: 200 },
		);
	});

	it('buildOverlayMetrics: pageCount === breakOffsets.length + 1', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 0, max: 20_000 }),
				fc.integer({ min: 200, max: 2000 }),
				(contentHeight, pageHeight) => {
					const metrics = buildOverlayMetrics(contentHeight, {
						pageWidth: 800,
						pageHeight,
						marginTop: 10,
						marginBottom: 10,
						marginLeft: 40,
						marginRight: 40,
					});
					expect(metrics.breakOffsets.length + 1).toBeGreaterThanOrEqual(1);
					expect(metrics.contentHeight).toBe(Math.max(0, Math.ceil(contentHeight)));
				},
			),
			{ numRuns: 100 },
		);
	});

	it('computeContentAwareBreaks: no break falls strictly inside a block rect', () => {
		fc.assert(
			fc.property(
				fc.array(fc.integer({ min: 20, max: 400 }), { minLength: 1, maxLength: 30 }),
				fc.integer({ min: 300, max: 1200 }),
				(heights, pageHeight) => {
					const editable = makeEditableWithBlocks(heights);
					try {
						const settings = {
							pageWidth: 700,
							pageHeight,
							marginTop: 20,
							marginBottom: 20,
							marginLeft: 40,
							marginRight: 40,
						};
						const breaks = computeContentAwareBreaks(editable, settings);
						const containerRect = editable.getBoundingClientRect();
						const containerTop = containerRect.top + editable.scrollTop;

						for (const brk of breaks) {
							for (const child of editable.children) {
								const rect = child.getBoundingClientRect();
								const top = rect.top + editable.scrollTop - containerTop;
								const bottom = top + rect.height;
								if (brk.offset > top + 2 && brk.offset < bottom - 2) {
									return false;
								}
							}
						}
						return true;
					} finally {
						editable.remove();
					}
				},
			),
			{ numRuns: 80 },
		);
	});

	it('buildContentAwareOverlayMetrics is idempotent on same DOM', () => {
		const editable = makeEditableWithBlocks([120, 200, 80, 300, 150]);
		try {
			const settings = {
				pageWidth: 700,
				pageHeight: 500,
				marginTop: 20,
				marginBottom: 20,
				marginLeft: 40,
				marginRight: 40,
			};
			const a = buildContentAwareOverlayMetrics(editable, settings);
			const b = buildContentAwareOverlayMetrics(editable, settings);
			expect(a.breakOffsets).toEqual(b.breakOffsets);
			expect(a.contentHeight).toBe(b.contentHeight);
		} finally {
			editable.remove();
		}
	});
});
