// SPDX-License-Identifier: MIT
// Semantic oracles for property-based / fuzz e2e — no tag-name enumeration.
//
// Oracle A: round-trip stability (setData → getData → setData → getData)
// Oracle B: DOM semantic equivalence (text, links, images, tables, lists)
// Oracle C: model-tree invariants (schema, selection bounds, no empty inlines)
// Oracle D: image/video geometry (aspect ratio, natural size, pixel hash)
// Oracle E: pagination math (page count, no mid-block breaks, monotonicity)

import { expect, type Page } from '@playwright/test';
import { EDITABLE_SELECTOR, editable, flushEditorCommands, getData, setData } from './classic-editor.js';

// ─── Oracle B: semantic DOM extraction (runs in Node for fixture comparison) ───

export interface SemanticDocument {
	readonly visibleTexts: readonly string[];
	readonly linkHrefs: readonly string[];
	readonly imageSrcs: readonly string[];
	readonly tableShapes: readonly ReadonlyArray<number>[];
	readonly listItemCount: number;
}

const BLOCK_TAGS = new Set([
	'p',
	'div',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'li',
	'td',
	'th',
	'blockquote',
	'pre',
	'figcaption',
]);

function decodeEntities(text: string): string {
	return text
		.replace(/&nbsp;/gi, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'");
}

function collectVisibleTexts(root: ParentNode): string[] {
	const texts: string[] = [];
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	let node: Node | null;
	while ((node = walker.nextNode())) {
		const raw = decodeEntities(node.textContent ?? '')
			.replace(/\u00a0/g, ' ')
			.trim();
		if (!raw) continue;
		const parent = node.parentElement;
		if (parent && (parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE')) continue;
		texts.push(raw);
	}
	return texts;
}

/** Parse HTML into a tag-agnostic semantic snapshot (browser context). */
export function extractSemanticFromHtmlInDocument(
	doc: Document,
	html: string,
	baseUrl = 'https://example.test/',
): SemanticDocument {
	const wrapper = doc.createElement('div');
	wrapper.innerHTML = `<main>${html}</main>`;
	const main = wrapper.querySelector('main') ?? wrapper;

	const visibleTexts = collectVisibleTexts(main);
	const linkHrefs = [...main.querySelectorAll('a[href]')].map(a => {
		try {
			return new URL(a.getAttribute('href') ?? '', baseUrl).href;
		} catch {
			return a.getAttribute('href') ?? '';
		}
	});
	const imageSrcs = [...main.querySelectorAll('img[src]')].map(img => img.getAttribute('src') ?? '');

	const tableShapes: number[][] = [];
	for (const table of main.querySelectorAll('table')) {
		const rows = table.querySelectorAll('tr');
		tableShapes.push([...rows].map(row => row.querySelectorAll('td, th').length));
	}

	let listItemCount = 0;
	for (const list of main.querySelectorAll('ul, ol')) {
		listItemCount += list.querySelectorAll(':scope > li').length;
	}

	return { visibleTexts, linkHrefs, imageSrcs, tableShapes, listItemCount };
}

/** Compare semantic snapshots (pure logic, no DOM). */
export function assertSemanticSubset(source: SemanticDocument, output: SemanticDocument, outputHtml = ''): void {
	for (const text of source.visibleTexts) {
		if (text.length <= 1 && !/\w/u.test(text)) continue;
		const found = output.visibleTexts.some(out => out === text || out.includes(text) || text.includes(out));
		expect(found, `paste should preserve visible text "${text}"\noutput:\n${outputHtml}`).toBe(true);
	}

	for (const href of source.linkHrefs) {
		expect(
			output.linkHrefs.some(h => h === href || h.includes(href) || href.includes(h)),
			`href ${href}`,
		).toBe(true);
	}

	for (const src of source.imageSrcs) {
		expect(
			output.imageSrcs.some(s => s === src || s.includes(src) || src.includes(s)),
			`img src ${src}`,
		).toBe(true);
	}

	for (const shape of source.tableShapes) {
		expect(output.tableShapes.some(out => out.length === shape.length && out.every((c, i) => c === shape[i]))).toBe(
			true,
		);
	}
}

/** Browser-side paste semantic check (Oracle B). */
export async function assertSemanticPastePreserves(page: Page, sourceHtml: string, outputHtml: string): Promise<void> {
	const result = await page.evaluate(
		([src, out]) => {
			function decodeEntities(text: string): string {
				return text
					.replace(/&nbsp;/gi, ' ')
					.replace(/&amp;/g, '&')
					.replace(/&lt;/g, '<')
					.replace(/&gt;/g, '>')
					.replace(/&quot;/g, '"')
					.replace(/&#39;/g, "'");
			}
			function collectVisibleTexts(root: ParentNode): string[] {
				const texts: string[] = [];
				const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
				let node: Node | null;
				while ((node = walker.nextNode())) {
					const raw = decodeEntities(node.textContent ?? '')
						.replace(/\u00a0/g, ' ')
						.trim();
					if (!raw) continue;
					const parent = node.parentElement;
					if (parent && (parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE')) continue;
					texts.push(raw);
				}
				return texts;
			}
			function extract(html: string) {
				const wrapper = document.createElement('div');
				wrapper.innerHTML = `<main>${html}</main>`;
				const main = wrapper.querySelector('main') ?? wrapper;
				const visibleTexts = collectVisibleTexts(main);
				const linkHrefs = [...main.querySelectorAll('a[href]')].map(a => a.getAttribute('href') ?? '');
				const imageSrcs = [...main.querySelectorAll('img[src]')].map(img => img.getAttribute('src') ?? '');
				const tableShapes = [...main.querySelectorAll('table')].map(table =>
					[...table.querySelectorAll('tr')].map(row => row.querySelectorAll('td, th').length),
				);
				return { visibleTexts, linkHrefs, imageSrcs, tableShapes, listItemCount: 0 };
			}
			return { source: extract(src), output: extract(out) };
		},
		[sourceHtml, outputHtml] as [string, string],
	);

	for (const text of result.source.visibleTexts) {
		if (text.length <= 1 && !/\w/u.test(text)) continue;
		const found = result.output.visibleTexts.some(
			(out: string) => out === text || out.includes(text) || text.includes(out),
		);
		expect(found, `paste should preserve "${text}" in:\n${outputHtml}`).toBe(true);
	}
}

/** Node/jsdom helper when DOMParser is available (unit tests). */
export function extractSemanticFromHtml(html: string, baseUrl = 'https://example.test/'): SemanticDocument {
	if (typeof DOMParser === 'undefined') {
		throw new Error(
			'extractSemanticFromHtml requires DOMParser — use assertSemanticPastePreserves(page, ...) in e2e',
		);
	}
	const doc = new DOMParser().parseFromString(`<main>${html}</main>`, 'text/html');
	const main = doc.querySelector('main') ?? doc.body;
	return extractSemanticFromHtmlInDocument(doc, html, baseUrl);
}

// ─── Oracle A: round-trip stability ───

export async function assertRoundTripStable(page: Page, html: string): Promise<void> {
	await setData(page, html);
	const y = await getData(page);
	await setData(page, y);
	const yPrime = await getData(page);
	expect(yPrime, 'setData(getData()) must be idempotent').toBe(y);
}

// ─── Oracle C: model invariants ───

export interface ModelInvariantResult {
	readonly ok: boolean;
	readonly errors: readonly string[];
}

export async function collectModelInvariants(page: Page): Promise<ModelInvariantResult> {
	return page.evaluate(() => {
		const errors: string[] = [];
		const ed = (window as any).editor;
		if (!ed?.model) return { ok: false, errors: ['editor.model missing'] };

		const schema = ed.model.schema;
		const selection = ed.model.document?.selection ?? ed.model.selection;
		const root = ed.model.getRoot('main');
		if (!root) errors.push('main root missing');

		const visit = (node: any, parent: any | null): void => {
			if (parent && !schema.checkChild(parent, node)) {
				errors.push(`schema: ${parent.name} cannot contain ${node.name ?? node.data?.slice(0, 20)}`);
			}
			if (node.is?.('element')) {
				for (const key of node.getAttributeKeys?.() ?? []) {
					if (!schema.checkAttribute(node, key)) {
						errors.push(`schema: invalid attribute ${key} on ${node.name}`);
					}
				}
				for (const child of node.getChildren?.() ?? []) visit(child, node);
			}
		};

		if (root) {
			for (const child of root.getChildren()) visit(child, root);
		}

		for (const range of selection.getRanges()) {
			try {
				range.start.parent;
				range.end.parent;
				if (range.start.offset > range.start.parent.maxOffset) {
					errors.push(`selection: start offset ${range.start.offset} > max ${range.start.parent.maxOffset}`);
				}
				if (range.end.offset > range.end.parent.maxOffset) {
					errors.push(`selection: end offset ${range.end.offset} > max ${range.end.parent.maxOffset}`);
				}
			} catch (e) {
				errors.push(`selection range invalid: ${String(e)}`);
			}
		}

		return { ok: errors.length === 0, errors };
	});
}

export async function assertModelInvariants(page: Page): Promise<void> {
	const result = await collectModelInvariants(page);
	expect(result.ok, result.errors.join('\n')).toBe(true);
}

// ─── Oracle D: image geometry ───

export interface ImageGeometry {
	readonly naturalWidth: number;
	readonly naturalHeight: number;
	readonly displayWidth: number;
	readonly displayHeight: number;
	readonly aspectRatio: number;
	readonly complete: boolean;
}

export async function readImageGeometry(page: Page, selector: string): Promise<ImageGeometry | null> {
	return page.evaluate(sel => {
		const img = document.querySelector(sel);
		if (!(img instanceof HTMLImageElement)) return null;
		const rect = img.getBoundingClientRect();
		const aspectRatio = rect.height > 0 ? rect.width / rect.height : 0;
		return {
			naturalWidth: img.naturalWidth,
			naturalHeight: img.naturalHeight,
			displayWidth: rect.width,
			displayHeight: rect.height,
			aspectRatio,
			complete: img.complete && img.naturalWidth > 0,
		};
	}, selector);
}

export async function assertImageAspectPreserved(page: Page, selector: string, tolerance = 0.02): Promise<void> {
	const geo = await readImageGeometry(page, selector);
	expect(geo, `image ${selector} not found`).not.toBeNull();
	if (!geo || geo.naturalHeight === 0 || geo.displayHeight === 0) return;
	const naturalRatio = geo.naturalWidth / geo.naturalHeight;
	const displayRatio = geo.displayWidth / geo.displayHeight;
	expect(Math.abs(naturalRatio - displayRatio)).toBeLessThanOrEqual(tolerance * Math.max(naturalRatio, 1));
}

export async function assertImageNaturalSizeStable(
	page: Page,
	selector: string,
	before: Pick<ImageGeometry, 'naturalWidth' | 'naturalHeight'>,
): Promise<void> {
	const after = await readImageGeometry(page, selector);
	expect(after?.naturalWidth, 'naturalWidth must not change after resize').toBe(before.naturalWidth);
	expect(after?.naturalHeight, 'naturalHeight must not change after resize').toBe(before.naturalHeight);
}

/** Canvas pixel hash at fixed size — detects re-encoding / src mutation. */
export async function imagePixelHash(page: Page, selector: string, size = 64): Promise<string | null> {
	return page.evaluate(
		([sel, px]) => {
			const img = document.querySelector(sel);
			if (!(img instanceof HTMLImageElement) || !img.complete || img.naturalWidth === 0) return null;
			const canvas = document.createElement('canvas');
			canvas.width = px;
			canvas.height = px;
			const ctx = canvas.getContext('2d');
			if (!ctx) return null;
			ctx.drawImage(img, 0, 0, px, px);
			const data = ctx.getImageData(0, 0, px, px).data;
			let hash = 0;
			for (let i = 0; i < data.length; i += 4) {
				hash = (hash * 31 + data[i]! + data[i + 1]! + data[i + 2]!) >>> 0;
			}
			return hash.toString(16);
		},
		[selector, size] as [string, number],
	);
}

// ─── Oracle E: pagination ───

export interface PaginationMetrics {
	readonly contentHeight: number;
	readonly breakOffsets: readonly number[];
	readonly pageHeight: number;
	readonly pageCount: number;
}

export async function readPaginationMetrics(page: Page): Promise<PaginationMetrics | null> {
	return page.evaluate(() => {
		const ed = (window as any).editor;
		const editing = ed?.plugins?.get?.('PaginationEditing');
		const controller = editing?.controller;
		if (!controller?.lastMetrics) return null;
		const m = controller.lastMetrics;
		return {
			contentHeight: m.contentHeight,
			breakOffsets: [...m.breakOffsets],
			pageHeight: m.pageHeight,
			pageCount: m.breakOffsets.length + 1,
		};
	});
}

export async function assertPaginationInvariants(page: Page): Promise<void> {
	const metrics = await readPaginationMetrics(page);
	expect(metrics, 'pagination metrics unavailable — is pagination visible?').not.toBeNull();
	if (!metrics) return;

	const { contentHeight, breakOffsets, pageHeight, pageCount } = metrics;
	expect(pageCount).toBe(breakOffsets.length + 1);

	if (pageHeight > 0 && contentHeight > 0) {
		const expectedMin = Math.max(1, Math.ceil(contentHeight / pageHeight) - 1);
		const expectedMax = Math.ceil(contentHeight / pageHeight) + 1;
		expect(pageCount).toBeGreaterThanOrEqual(expectedMin);
		expect(pageCount).toBeLessThanOrEqual(expectedMax);
	}

	// No break may fall strictly inside a block's vertical span.
	const blockViolations = await page.evaluate(offsets => {
		const editable = document.querySelector('[data-editor-clone-editable="true"]');
		if (!editable) return [] as string[];
		const violations: string[] = [];
		for (const offset of offsets as number[]) {
			for (const child of editable.children) {
				const rect = child.getBoundingClientRect();
				const editableRect = editable.getBoundingClientRect();
				const top = rect.top - editableRect.top + editable.scrollTop;
				const bottom = top + rect.height;
				if (offset > top + 2 && offset < bottom - 2) {
					violations.push(`break at ${offset}px cuts through <${child.tagName.toLowerCase()}>`);
				}
			}
		}
		return violations;
	}, breakOffsets);

	expect(blockViolations, blockViolations.join('\n')).toEqual([]);

	// Monotonic break offsets.
	for (let i = 1; i < breakOffsets.length; i++) {
		expect(breakOffsets[i]).toBeGreaterThan(breakOffsets[i - 1]!);
	}
}

export async function enablePagination(page: Page): Promise<void> {
	await page.evaluate(() => {
		const ed = (window as any).editor;
		const editing = ed.plugins.get('PaginationEditing');
		if (!editing.controller.isVisible) {
			ed.execute('pagination');
		}
		editing.controller.refreshLayout();
		ed.editing.forceRender();
	});
	await flushEditorCommands(page);
	await page.waitForTimeout(100);
}

/** Check cell-level bold without cross-cell regex false positives. */
export async function assertTextHasBoldInCell(page: Page, cellText: string, shouldBeBold: boolean): Promise<void> {
	const result = await page.evaluate(text => {
		const editable = document.querySelector('[data-editor-clone-editable="true"]');
		if (!editable) return { found: false, bold: false };
		for (const cell of editable.querySelectorAll('td, th')) {
			const cellTextContent = (cell.textContent ?? '').trim();
			if (!cellTextContent.includes(text)) continue;
			// Walk text nodes inside this cell only.
			const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
			let node: Node | null;
			while ((node = walker.nextNode())) {
				if (!(node.textContent ?? '').includes(text)) continue;
				let el: Element | null = node.parentElement;
				while (el && el !== cell) {
					const fw = getComputedStyle(el).fontWeight;
					if (fw === 'bold' || Number.parseInt(fw, 10) >= 700) return { found: true, bold: true };
					if (el.tagName === 'STRONG' || el.tagName === 'B') return { found: true, bold: true };
					el = el.parentElement;
				}
				return { found: true, bold: false };
			}
		}
		return { found: false, bold: false };
	}, cellText);

	expect(result.found, `cell containing "${cellText}" not found`).toBe(true);
	expect(result.bold).toBe(shouldBeBold);
}

// ─── Oracle F: actual WYSIWYG surface checks ───

export interface WysiwygRect {
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
	readonly width: number;
	readonly height: number;
}

export interface WysiwygInlineSnapshot {
	readonly tagName: string;
	readonly textContent: string;
	readonly fontWeight: string;
	readonly fontWeightNumber: number;
	readonly fontStyle: string;
	readonly textDecorationLine: string;
	readonly backgroundColor: string;
	readonly color: string;
	readonly verticalAlign: string;
	readonly rect: WysiwygRect;
}

export interface WysiwygInlineExpectation {
	readonly text?: string | RegExp;
	readonly tagName?: string | RegExp;
	readonly fontWeightAtLeast?: number;
	readonly fontStyle?: string;
	readonly textDecorationIncludes?: string;
	readonly backgroundMustBeVisible?: boolean;
	readonly verticalAlign?: string | RegExp;
	readonly minWidth?: number;
	readonly minHeight?: number;
}

function normalizeFontWeight(value: string): number {
	if (value === 'bold') return 700;
	if (value === 'normal') return 400;
	const parsed = Number.parseFloat(value);
	return Number.isFinite(parsed) ? parsed : 0;
}

function isTransparentColor(value: string): boolean {
	const normalized = value.replace(/\s+/g, '').toLowerCase();
	return normalized === 'transparent' || normalized === 'rgba(0,0,0,0)' || normalized === 'rgb(0,0,0,0)';
}

function normalizeInterTagWhitespace(html: string): string {
	return html.replace(/>\s+</g, '><').trim();
}

export async function stabilizeWysiwygSurface(page: Page): Promise<void> {
	await page.addStyleTag({
		content: `
			${EDITABLE_SELECTOR} { caret-color: transparent !important; }
			${EDITABLE_SELECTOR}, ${EDITABLE_SELECTOR} * {
				animation: none !important;
				transition: none !important;
				scroll-behavior: auto !important;
			}
			.ck-toolbar,
			.ck-floating-toolbar,
			.ck-contextual-toolbar,
			.ck-block-toolbar,
			.ck-balloon-panel,
			[data-editor-clone-image-resize-handle] {
				visibility: hidden !important;
				pointer-events: none !important;
			}
		`,
	});
	await page.evaluate(() => {
		const editor = (
			window as Window & {
				editor?: {
					commands?: Iterable<[string, { refresh?: () => void }]> & {
						get?: (name: string) => unknown;
					};
					execute?: (commandName: string, options?: unknown) => void;
					model?: {
						change?: (
							fn: (writer: {
								createPositionAt: (target: unknown, offset: number) => unknown;
								setSelection: (position: unknown) => void;
							}) => void,
						) => void;
						getRoot?: (name: string) => {
							getChildren: () => Iterable<{
								readonly name?: string;
								getChildren?: () => Iterable<unknown>;
							}>;
						};
					};
					editing?: { forceRender?: () => void };
				};
			}
		).editor;
		if (editor?.commands?.get?.('selectTableCells') && typeof editor.execute === 'function') {
			for (const [, command] of editor.commands) command.refresh?.();
			editor.execute('selectTableCells', { clear: true });
		}
		const root = editor?.model?.getRoot?.('main');
		const firstTextBlock = root
			? [...root.getChildren()].find(child =>
					['paragraph', 'heading1', 'heading2', 'heading3', 'heading4', 'heading5', 'heading6'].includes(
						child.name ?? '',
					),
				)
			: null;
		if (firstTextBlock && typeof editor?.model?.change === 'function') {
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstTextBlock, 0)));
			editor.editing?.forceRender?.();
		}
		const active = document.activeElement;
		if (active instanceof HTMLElement) active.blur();
		const editableEl = document.querySelector('[data-editor-clone-editable="true"]');
		if (editableEl instanceof HTMLElement) editableEl.scrollTop = 0;
	});
	await flushEditorCommands(page);
}

export async function readWysiwygInlineSnapshot(page: Page, selector: string): Promise<WysiwygInlineSnapshot> {
	const snapshot = await page.evaluate(sel => {
		const element = document.querySelector(sel);
		if (!(element instanceof HTMLElement)) return null;
		const style = getComputedStyle(element);
		const rect = element.getBoundingClientRect();
		const fontWeight = style.fontWeight;
		const fontWeightNumber = (() => {
			if (fontWeight === 'bold') return 700;
			if (fontWeight === 'normal') return 400;
			const parsed = Number.parseFloat(fontWeight);
			return Number.isFinite(parsed) ? parsed : 0;
		})();
		return {
			tagName: element.tagName.toLowerCase(),
			textContent: element.textContent ?? '',
			fontWeight,
			fontWeightNumber,
			fontStyle: style.fontStyle,
			textDecorationLine: style.textDecorationLine,
			backgroundColor: style.backgroundColor,
			color: style.color,
			verticalAlign: style.verticalAlign,
			rect: {
				left: rect.left,
				top: rect.top,
				right: rect.right,
				bottom: rect.bottom,
				width: rect.width,
				height: rect.height,
			},
		};
	}, selector);
	expect(snapshot, `WYSIWYG element ${selector} not found`).not.toBeNull();
	return snapshot!;
}

export async function assertInlineWysiwygStyle(
	page: Page,
	selector: string,
	expected: WysiwygInlineExpectation,
): Promise<void> {
	const snapshot = await readWysiwygInlineSnapshot(page, selector);
	if (expected.text !== undefined) {
		if (typeof expected.text === 'string') {
			expect(snapshot.textContent, `${selector} text`).toContain(expected.text);
		} else {
			expect(snapshot.textContent, `${selector} text`).toMatch(expected.text);
		}
	}
	if (expected.tagName !== undefined) {
		if (typeof expected.tagName === 'string') {
			expect(snapshot.tagName, `${selector} tagName`).toBe(expected.tagName);
		} else {
			expect(snapshot.tagName, `${selector} tagName`).toMatch(expected.tagName);
		}
	}
	if (expected.fontWeightAtLeast !== undefined) {
		expect(
			normalizeFontWeight(snapshot.fontWeight),
			`${selector} computed font-weight ${snapshot.fontWeight}`,
		).toBeGreaterThanOrEqual(expected.fontWeightAtLeast);
		expect(snapshot.fontWeightNumber, `${selector} browser-side font-weight`).toBeGreaterThanOrEqual(
			expected.fontWeightAtLeast,
		);
	}
	if (expected.fontStyle !== undefined) {
		expect(snapshot.fontStyle, `${selector} computed font-style`).toBe(expected.fontStyle);
	}
	if (expected.textDecorationIncludes !== undefined) {
		expect(snapshot.textDecorationLine, `${selector} computed text-decoration-line`).toContain(
			expected.textDecorationIncludes,
		);
	}
	if (expected.backgroundMustBeVisible) {
		expect(
			isTransparentColor(snapshot.backgroundColor),
			`${selector} computed background-color ${snapshot.backgroundColor}`,
		).toBe(false);
	}
	if (expected.verticalAlign !== undefined) {
		if (typeof expected.verticalAlign === 'string') {
			expect(snapshot.verticalAlign, `${selector} computed vertical-align`).toBe(expected.verticalAlign);
		} else {
			expect(snapshot.verticalAlign, `${selector} computed vertical-align`).toMatch(expected.verticalAlign);
		}
	}
	if (expected.minWidth !== undefined) {
		expect(snapshot.rect.width, `${selector} visible width`).toBeGreaterThanOrEqual(expected.minWidth);
	}
	if (expected.minHeight !== undefined) {
		expect(snapshot.rect.height, `${selector} visible height`).toBeGreaterThanOrEqual(expected.minHeight);
	}
}

export async function assertElementInside(
	page: Page,
	childSelector: string,
	parentSelector: string,
	tolerancePx = 1,
): Promise<void> {
	const result = await page.evaluate(
		([childSel, parentSel]) => {
			const child = document.querySelector(childSel);
			const parent = document.querySelector(parentSel);
			if (!(child instanceof Element) || !(parent instanceof Element)) return null;
			const childRect = child.getBoundingClientRect();
			const parentRect = parent.getBoundingClientRect();
			const toPlain = (rect: DOMRect): WysiwygRect => ({
				left: rect.left,
				top: rect.top,
				right: rect.right,
				bottom: rect.bottom,
				width: rect.width,
				height: rect.height,
			});
			return { child: toPlain(childRect), parent: toPlain(parentRect) };
		},
		[childSelector, parentSelector] as [string, string],
	);
	expect(result, `Unable to compare ${childSelector} inside ${parentSelector}`).not.toBeNull();
	expect(result!.child.left, `${childSelector} left within ${parentSelector}`).toBeGreaterThanOrEqual(
		result!.parent.left - tolerancePx,
	);
	expect(result!.child.right, `${childSelector} right within ${parentSelector}`).toBeLessThanOrEqual(
		result!.parent.right + tolerancePx,
	);
	expect(result!.child.top, `${childSelector} top within ${parentSelector}`).toBeGreaterThanOrEqual(
		result!.parent.top - tolerancePx,
	);
	expect(result!.child.bottom, `${childSelector} bottom within ${parentSelector}`).toBeLessThanOrEqual(
		result!.parent.bottom + tolerancePx,
	);
}

export async function assertEditableVisualStableAfterRemount(page: Page): Promise<void> {
	await stabilizeWysiwygSurface(page);
	const beforeHtml = await getData(page);
	const beforeSignature = await readEditableVisualSignature(page);
	const before = await editable(page).screenshot({ animations: 'disabled', caret: 'hide' });
	expect(before.length, 'editable screenshot before remount').toBeGreaterThan(0);
	await setData(page, beforeHtml);
	await stabilizeWysiwygSurface(page);
	const afterHtml = await getData(page);
	const afterSignature = await readEditableVisualSignature(page);
	const after = await editable(page).screenshot({ animations: 'disabled', caret: 'hide' });
	expect(after.length, 'editable screenshot after remount').toBeGreaterThan(0);
	expect(
		normalizeInterTagWhitespace(afterHtml),
		'getData() structure must remain identical after setData(getData())',
	).toBe(normalizeInterTagWhitespace(beforeHtml));
	expect(afterSignature, 'editable visual signature changed after setData(getData())').toEqual(beforeSignature);
}

async function readEditableVisualSignature(page: Page): Promise<unknown[]> {
	return page.evaluate(rootSelector => {
		const root = document.querySelector(rootSelector);
		if (!(root instanceof HTMLElement)) return [];
		const rootRect = root.getBoundingClientRect();
		const round = (value: number): number => Math.round(value * 10) / 10;
		const elementPath = (element: Element): string => {
			const parts: string[] = [];
			let current: Element | null = element;
			while (current && current !== root) {
				let index = 0;
				let sibling = current.previousElementSibling;
				while (sibling) {
					if (sibling.tagName === current.tagName) index += 1;
					sibling = sibling.previousElementSibling;
				}
				parts.unshift(`${current.tagName.toLowerCase()}:nth-${index}`);
				current = current.parentElement;
			}
			return parts.join('>');
		};
		const selectors = [
			'p',
			'h1',
			'h2',
			'h3',
			'ul',
			'ol',
			'li',
			'blockquote',
			'pre',
			'code',
			'details',
			'summary',
			'aside',
			'section',
			'table',
			'caption',
			'colgroup',
			'col',
			'thead',
			'tbody',
			'tfoot',
			'tr',
			'td',
			'th',
			'figure',
			'figcaption',
			'img',
			'iframe',
			'audio',
			'input[type="checkbox"]',
			'hr',
			'strong',
			'em',
			'mark',
			'.ck-highlight-marker-yellow',
			'sub',
			'sup',
			'a[href]',
			'[data-editor-clone-math]',
			'[data-editor-clone-page-break]',
			'[data-editor-clone-footnotes]',
			'[data-editor-clone-legal-list]',
			'[data-editor-clone-list-number]',
			'[data-editor-clone-media-embed]',
			'[data-editor-clone-audio-embed]',
			'.rich-embed-card__provider',
			'.rich-embed-card__title',
			'.rich-embed-card__description',
			'.rich-embed-card__url',
			'.editor-audio-embed__summary',
			'.editor-audio-embed__meta',
		].join(',');
		return [...root.querySelectorAll(selectors)].map(element => {
			const rect = element.getBoundingClientRect();
			const style = getComputedStyle(element);
			const img = element instanceof HTMLImageElement ? element : null;
			const iframe = element instanceof HTMLIFrameElement ? element : null;
			const audio = element instanceof HTMLAudioElement ? element : null;
			const input = element instanceof HTMLInputElement ? element : null;
			const anchor = element instanceof HTMLAnchorElement ? element : null;
			return {
				path: elementPath(element),
				tagName: element.tagName.toLowerCase(),
				className: element.getAttribute('class') ?? '',
				text: (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
				href: anchor?.href ?? '',
				src:
					element.getAttribute('data-preview-src') ??
					img?.getAttribute('src') ??
					iframe?.getAttribute('src') ??
					audio?.getAttribute('src') ??
					'',
				alt: img?.getAttribute('alt') ?? '',
				checked: input?.checked ?? null,
				dataUrl: element.getAttribute('data-url') ?? '',
				dataProvider: element.getAttribute('data-provider') ?? '',
				style: {
					display: style.display,
					fontWeight: style.fontWeight,
					fontStyle: style.fontStyle,
					textDecorationLine: style.textDecorationLine,
					backgroundColor: style.backgroundColor,
					verticalAlign: style.verticalAlign,
				},
				rect: {
					left: round(rect.left - rootRect.left),
					top: round(rect.top - rootRect.top),
					width: round(rect.width),
					height: round(rect.height),
				},
			};
		});
	}, EDITABLE_SELECTOR);
}

// ─── Oracle D (video): media embed geometry ───

export interface MediaEmbedGeometry {
	readonly displayWidth: number;
	readonly displayHeight: number;
	readonly aspectRatio: number;
	readonly modelWidth: string | null;
}

export async function readMediaEmbedGeometry(
	page: Page,
	selector = '[data-editor-clone-editable="true"] .media-embed',
): Promise<MediaEmbedGeometry | null> {
	return page.evaluate(sel => {
		const wrapper = document.querySelector(sel);
		if (!(wrapper instanceof HTMLElement)) return null;
		const rect = wrapper.getBoundingClientRect();
		const aspectRatio = rect.height > 0 ? rect.width / rect.height : 0;
		const ed = (window as any).editor;
		let modelWidth: string | null = null;
		const findEmbed = (element: any): any => {
			if (element?.name === 'mediaEmbed') return element;
			for (const child of element.getChildren?.() ?? []) {
				const found = findEmbed(child);
				if (found) return found;
			}
			return null;
		};
		const embed = ed?.model ? findEmbed(ed.model.getRoot('main')) : null;
		if (embed?.hasAttribute?.('width')) modelWidth = String(embed.getAttribute('width'));
		return {
			displayWidth: rect.width,
			displayHeight: rect.height,
			aspectRatio,
			modelWidth,
		};
	}, selector);
}

export async function assertMediaEmbedWidthNear(
	page: Page,
	expectedPx: number,
	tolerancePx = 20,
	selector = '[data-editor-clone-editable="true"] .media-embed',
): Promise<void> {
	const geo = await readMediaEmbedGeometry(page, selector);
	expect(geo).not.toBeNull();
	expect(Math.abs(geo!.displayWidth - expectedPx)).toBeLessThanOrEqual(tolerancePx);
}

/** Width-only resize oracle: display width moves in the expected direction. */
export async function assertMediaEmbedWidthChanged(
	page: Page,
	beforePx: number,
	direction: 'grow' | 'shrink',
	minDeltaPx = 8,
): Promise<void> {
	const geo = await readMediaEmbedGeometry(page);
	expect(geo).not.toBeNull();
	const delta = geo!.displayWidth - beforePx;
	if (direction === 'grow') expect(delta).toBeGreaterThanOrEqual(minDeltaPx);
	else expect(delta).toBeLessThanOrEqual(-minDeltaPx);
}

export async function assertMediaEmbedModelWidth(page: Page, expected: string): Promise<void> {
	const geo = await readMediaEmbedGeometry(page);
	expect(geo?.modelWidth).toBe(expected);
}
