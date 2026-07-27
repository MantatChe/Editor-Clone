// SPDX-License-Identifier: MIT

import { parseStyleAttribute } from './inline-styles/index.js';

interface MutableStyleDeclaration {
	value: string;
	important: boolean;
}

type MutableStyleMap = Map<string, MutableStyleDeclaration>;

const BORDER_WIDTH_PROPS = ['border-width', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'];
const BORDER_STYLE_PROPS = ['border-style', 'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style'];
const BORDER_COLOR_PROPS = ['border-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'];

/**
 * Normalize table border CSS before the HTML is sent to a Word-export backend.
 *
 * Browser/editor table properties often store border styling as separate CSS
 * declarations (`border-width`, `border-style`, `border-color`). Several DOCX
 * conversion stacks only honor the shorthand value or only inspect individual
 * cell declarations, so the exporter makes both the table and its cells carry
 * explicit shorthand borders while preserving the original styling.
 */
export function normalizeWordTableBorders(html: string): string {
	if (typeof DOMParser === 'undefined') return html;

	const isFullDocument = /<!doctype\s+html|<html[\s>]|<body[\s>]/iu.test(html);
	const document = new DOMParser().parseFromString(isFullDocument ? html : `<body>${html}</body>`, 'text/html');

	for (const table of document.querySelectorAll('table')) {
		const tableBorder = ensureBorderShorthand(table);
		if (tableBorder) {
			const tableStyle = readStyle(table);
			if (!tableStyle.has('border-collapse')) {
				tableStyle.set('border-collapse', { value: 'collapse', important: false });
				writeStyle(table, tableStyle);
			}
		}

		for (const cell of table.querySelectorAll('td, th')) {
			const ownBorder = ensureBorderShorthand(cell);
			if (!ownBorder && tableBorder) {
				const cellStyle = readStyle(cell);
				cellStyle.set('border', { value: tableBorder, important: false });
				writeStyle(cell, cellStyle);
			}
			if (cell.tagName.toLowerCase() === 'th') ensureTableHeaderTextAlignment(cell);
		}
	}

	return isFullDocument ? serializeDocument(document) : (document.body?.innerHTML ?? '');
}

function ensureTableHeaderTextAlignment(element: Element): void {
	const style = readStyle(element);
	if (style.has('text-align')) return;
	style.set('text-align', { value: 'left', important: false });
	writeStyle(element, style);
}

function ensureBorderShorthand(element: Element): string | null {
	const style = readStyle(element);
	const existing = style.get('border');
	if (existing?.value) return existing.value;

	const border = borderFromStyle(style) ?? borderFromAttribute(element);
	if (!border) return null;

	style.set('border', { value: border, important: false });
	writeStyle(element, style);
	return border;
}

function borderFromStyle(style: MutableStyleMap): string | null {
	const width = firstValue(style, BORDER_WIDTH_PROPS);
	const kind = firstValue(style, BORDER_STYLE_PROPS);
	const color = firstValue(style, BORDER_COLOR_PROPS);
	if (!width && !kind && !color) return null;
	return `${width ?? '1px'} ${kind ?? 'solid'} ${color ?? 'currentColor'}`;
}

function borderFromAttribute(element: Element): string | null {
	const value = element.getAttribute('border')?.trim();
	if (!value) return null;
	return /^\d+(?:\.\d+)?$/u.test(value) ? `${value}px solid currentColor` : value;
}

function readStyle(element: Element): MutableStyleMap {
	const style = new Map<string, MutableStyleDeclaration>();
	for (const declaration of parseStyleAttribute(element.getAttribute('style') ?? '')) {
		style.set(declaration.property, {
			value: declaration.value,
			important: declaration.important,
		});
	}
	return style;
}

function writeStyle(element: Element, style: MutableStyleMap): void {
	if (style.size === 0) {
		element.removeAttribute('style');
		return;
	}
	element.setAttribute(
		'style',
		[...style.entries()]
			.map(([property, declaration]) =>
				`${property}: ${declaration.value}${declaration.important ? ' !important' : ''};`,
			)
			.join(' '),
	);
}

function firstValue(style: MutableStyleMap, names: readonly string[]): string | null {
	for (const name of names) {
		const value = style.get(name)?.value;
		if (value) return value;
	}
	return null;
}

function serializeDocument(document: Document): string {
	const doctype = document.doctype ? `<!DOCTYPE ${document.doctype.name}>` : '';
	return `${doctype}${document.documentElement.outerHTML}`;
}
