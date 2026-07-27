// SPDX-License-Identifier: MIT

import type { PaginationPageSettings } from './paginationconfig.js';

/**
 * Content-aware page break computation.
 *
 * Instead of blindly slicing at fixed intervals, this walks the
 * DOM children of the editable area and finds natural break points
 * (between block elements) that keep each page within its height budget.
 *
 * Rules:
 *  1. Never break inside a block element if the element fits on a page.
 *  2. If a block element is taller than an entire page, break after it
 *     (unavoidable overflow — the element itself is bigger than a page).
 *  3. Keep headings (h1-h6) together with the next sibling (orphan control).
 *  4. Avoid leaving only 1 line of a paragraph on the old page (widow)
 *     or only 1 line on the new page (orphan) — approximate with a
 *     minimum-height threshold.
 *  5. Manual page-break-before/page-break-after CSS is respected.
 */

/** Minimum content height (px) that must remain on the old page before a break. */
const WIDOW_THRESHOLD = 40;
/** Minimum content height (px) that must appear on the new page after a break. */
const ORPHAN_THRESHOLD = 40;

export interface ContentAwareBreak {
	/** Y offset (px) from the top of the editable where this page break sits. */
	readonly offset: number;
	/** The DOM element immediately after the break (first element on the new page). */
	readonly afterElement: Element | null;
}

/**
 * Walk the direct children of `editableElement` and compute page break
 * offsets that respect block boundaries.
 */
export function computeContentAwareBreaks(
	editableElement: HTMLElement,
	settings: PaginationPageSettings,
): ContentAwareBreak[] {
	const usableHeight = settings.pageHeight - settings.marginTop - settings.marginBottom;
	if (usableHeight <= 0) return [];

	const breaks: ContentAwareBreak[] = [];
	const containerRect = editableElement.getBoundingClientRect();
	const containerTop = containerRect.top + editableElement.scrollTop;

	let pageRemaining = usableHeight;
	let pageStartOffset = 0;

	const children = editableElement.children;
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		const rect = child.getBoundingClientRect();
		const childTop = rect.top + editableElement.scrollTop - containerTop;
		const childHeight = rect.height;

		// Respect explicit CSS page-break-before.
		const style = getComputedStyle(child);
		if (style.pageBreakBefore === 'always' || style.breakBefore === 'page') {
			if (childTop > pageStartOffset + WIDOW_THRESHOLD) {
				breaks.push({ offset: childTop, afterElement: child });
				pageStartOffset = childTop;
				pageRemaining = usableHeight;
			}
		}

		// Does this block fit on the current page?
		if (childHeight <= pageRemaining) {
			pageRemaining -= childHeight;
		} else {
			// Block doesn't fit. Find the best break point.
			// If the block itself is taller than a full page, we have to
			// let it overflow and break after it.
			if (childHeight > usableHeight) {
				// Oversized block: break after it.
				const afterEnd = childTop + childHeight;
				breaks.push({ offset: afterEnd, afterElement: children[i + 1] ?? null });
				pageStartOffset = afterEnd;
				pageRemaining = usableHeight;
				continue;
			}

			// Heading orphan control: if the previous element is a heading,
			// move the break to before the heading so they stay together.
			let breakOffset = childTop;
			let afterEl: Element | null = child;
			if (i > 0) {
				const prev = children[i - 1]!;
				const prevTag = prev.tagName?.toLowerCase() ?? '';
				if (/^h[1-6]$/.test(prevTag)) {
					const prevRect = prev.getBoundingClientRect();
					const prevTop = prevRect.top + editableElement.scrollTop - containerTop;
					// Only pull back if the heading wasn't the very first thing on the page.
					if (prevTop > pageStartOffset + WIDOW_THRESHOLD) {
						breakOffset = prevTop;
						afterEl = prev;
					}
				}
			}

			// Widow check: if breaking here would leave less than WIDOW_THRESHOLD
			// on the old page, move the break one block earlier.
			const onOldPage = breakOffset - pageStartOffset;
			if (onOldPage < WIDOW_THRESHOLD && i > 0) {
				const prev = children[i - 1]!;
				const prevRect = prev.getBoundingClientRect();
				const prevTop = prevRect.top + editableElement.scrollTop - containerTop;
				if (prevTop > pageStartOffset) {
					breakOffset = prevTop;
					afterEl = prev;
				}
			}

			breaks.push({ offset: breakOffset, afterElement: afterEl });
			pageStartOffset = breakOffset;
			pageRemaining = usableHeight - childHeight;
		}

		// Respect explicit CSS page-break-after.
		if (style.pageBreakAfter === 'always' || style.breakAfter === 'page') {
			const afterEnd = childTop + childHeight;
			breaks.push({ offset: afterEnd, afterElement: children[i + 1] ?? null });
			pageStartOffset = afterEnd;
			pageRemaining = usableHeight;
		}
	}

	return breaks;
}

// ─── Legacy API (kept for overlay rendering compatibility) ───

/** Y offsets (px) where a new page begins after the first page. */
export function computePageBreakOffsets(contentHeight: number, pageHeight: number): number[] {
	if (pageHeight <= 0 || contentHeight <= pageHeight) return [];
	const offsets: number[] = [];
	for (let offset = pageHeight; offset < contentHeight; offset += pageHeight) {
		offsets.push(offset);
	}
	return offsets;
}

export interface PaginationMarginBand {
	readonly top: number;
	readonly bottom: number;
}

export interface PaginationOverlayMetrics {
	readonly contentHeight: number;
	readonly breakOffsets: number[];
	readonly marginLeft: number;
	readonly marginRight: number;
	readonly marginTop: number;
	readonly marginBottom: number;
	readonly pageWidth: number;
	readonly pageHeight: number;
	readonly marginBands: readonly PaginationMarginBand[];
	/** Content-aware breaks when an editable element is available. */
	readonly contentAwareBreaks?: readonly ContentAwareBreak[];
}

export function buildMarginBands(
	contentHeight: number,
	pageHeight: number,
	marginTop: number,
	marginBottom: number,
): PaginationMarginBand[] {
	if (pageHeight <= 0 || contentHeight <= 0) return [];
	const bands: PaginationMarginBand[] = [];
	for (let pageStart = 0; pageStart < contentHeight; pageStart += pageHeight) {
		bands.push({
			top: pageStart + marginTop,
			bottom: Math.min(contentHeight, pageStart + pageHeight) - marginBottom,
		});
	}
	return bands;
}

export function buildOverlayMetrics(contentHeight: number, settings: PaginationPageSettings): PaginationOverlayMetrics {
	const safeHeight = Math.max(0, Math.ceil(contentHeight));
	return {
		contentHeight: safeHeight,
		breakOffsets: computePageBreakOffsets(safeHeight, settings.pageHeight),
		marginLeft: settings.marginLeft,
		marginRight: settings.marginRight,
		marginTop: settings.marginTop,
		marginBottom: settings.marginBottom,
		pageWidth: settings.pageWidth,
		pageHeight: settings.pageHeight,
		marginBands: buildMarginBands(safeHeight, settings.pageHeight, settings.marginTop, settings.marginBottom),
	};
}

/**
 * Enhanced overlay metrics that uses content-aware breaks when an
 * editable element is provided.
 */
export function buildContentAwareOverlayMetrics(
	editableElement: HTMLElement,
	settings: PaginationPageSettings,
): PaginationOverlayMetrics {
	const contentHeight = Math.max(0, Math.ceil(editableElement.scrollHeight));
	const contentBreaks = computeContentAwareBreaks(editableElement, settings);
	return {
		contentHeight,
		breakOffsets: contentBreaks.map(b => b.offset),
		marginLeft: settings.marginLeft,
		marginRight: settings.marginRight,
		marginTop: settings.marginTop,
		marginBottom: settings.marginBottom,
		pageWidth: settings.pageWidth,
		pageHeight: settings.pageHeight,
		marginBands: buildMarginBands(contentHeight, settings.pageHeight, settings.marginTop, settings.marginBottom),
		contentAwareBreaks: contentBreaks,
	};
}

export function renderPaginationOverlay(container: HTMLElement, metrics: PaginationOverlayMetrics): void {
	container.style.height = `${metrics.contentHeight}px`;
	container.replaceChildren();

	const leftGuide = document.createElement('div');
	leftGuide.className = 'editor-pagination-margin editor-pagination-margin--left';
	leftGuide.style.left = `${metrics.marginLeft}px`;
	container.appendChild(leftGuide);

	const rightGuide = document.createElement('div');
	rightGuide.className = 'editor-pagination-margin editor-pagination-margin--right';
	rightGuide.style.left = `${metrics.marginLeft + metrics.pageWidth}px`;
	container.appendChild(rightGuide);

	const pageFrame = document.createElement('div');
	pageFrame.className = 'editor-pagination-page-frame';
	pageFrame.style.width = `${metrics.pageWidth}px`;
	pageFrame.style.marginLeft = `${metrics.marginLeft}px`;
	pageFrame.style.height = `${metrics.contentHeight}px`;
	container.appendChild(pageFrame);

	for (const band of metrics.marginBands) {
		if (band.top > 0) {
			const topGuide = document.createElement('div');
			topGuide.className = 'editor-pagination-margin editor-pagination-margin--top';
			topGuide.style.top = `${band.top}px`;
			container.appendChild(topGuide);
		}
		if (band.bottom > band.top) {
			const bottomGuide = document.createElement('div');
			bottomGuide.className = 'editor-pagination-margin editor-pagination-margin--bottom';
			bottomGuide.style.top = `${band.bottom}px`;
			container.appendChild(bottomGuide);
		}
	}

	for (const offset of metrics.breakOffsets) {
		const line = document.createElement('div');
		line.className = 'editor-pagination-break';
		line.style.top = `${offset}px`;
		container.appendChild(line);
	}
}
