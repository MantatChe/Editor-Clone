// SPDX-License-Identifier: MIT

import { EMPTY_FULL_PAGE_SNAPSHOT, type FullPageSnapshot } from './fullpagesnapshot.js';

export interface ParsedFullPageHtml {
	readonly snapshot: FullPageSnapshot;
	readonly bodyHtml: string;
}

function readDoctype(html: string): string | null {
	const match = html.match(/^\s*(<!DOCTYPE[^>]*>)/i);
	return match?.[1] ?? null;
}

function isFullPageDocument(html: string): boolean {
	return /<\s*html\b/i.test(html) || /<\s*head\b/i.test(html) || /<\s*body\b/i.test(html);
}

function readTagAttributes(html: string, tagName: string): string {
	const match = new RegExp(`<\\s*${tagName}\\b([^>]*)>`, 'i').exec(html);
	return match?.[1]?.trim().replace(/\s+/g, ' ') ?? '';
}

function readElementInnerHtml(html: string, tagName: string): string | null {
	const open = new RegExp(`<\\s*${tagName}\\b[^>]*>`, 'i').exec(html);
	if (!open) return null;
	const innerStart = open.index + open[0].length;
	const close = new RegExp(`<\\/\\s*${tagName}\\s*>`, 'i').exec(html.slice(innerStart));
	if (!close) return html.slice(innerStart);
	return html.slice(innerStart, innerStart + close.index);
}

function readBodyHtml(html: string): string {
	const bodyHtml = readElementInnerHtml(html, 'body');
	if (bodyHtml !== null) return bodyHtml.trim();
	if (!/<\s*html\b/i.test(html)) return html.trim();

	const htmlInner = readElementInnerHtml(html, 'html') ?? html;
	const headOpen = /<\s*head\b[^>]*>/i.exec(htmlInner);
	if (!headOpen) return htmlInner.trim();
	const headClose = /<\/\s*head\s*>/i.exec(htmlInner.slice(headOpen.index + headOpen[0].length));
	if (!headClose) return htmlInner.slice(0, headOpen.index).trim();
	const afterHead = headOpen.index + headOpen[0].length + headClose.index + headClose[0].length;
	return `${htmlInner.slice(0, headOpen.index)}${htmlInner.slice(afterHead)}`.trim();
}

/** Splits a full-page HTML document into preserved envelope and editable body HTML. */
export function parseFullPageHtml(html: string): ParsedFullPageHtml {
	const trimmed = html.trim();
	if (!trimmed) {
		return { snapshot: EMPTY_FULL_PAGE_SNAPSHOT, bodyHtml: '' };
	}
	if (!isFullPageDocument(trimmed)) {
		return { snapshot: EMPTY_FULL_PAGE_SNAPSHOT, bodyHtml: trimmed };
	}

	return {
		snapshot: {
			isFullPage: true,
			doctype: readDoctype(trimmed),
			htmlAttributes: readTagAttributes(trimmed, 'html'),
			headHtml: readElementInnerHtml(trimmed, 'head') ?? '',
			bodyAttributes: readTagAttributes(trimmed, 'body'),
		},
		bodyHtml: readBodyHtml(trimmed),
	};
}
