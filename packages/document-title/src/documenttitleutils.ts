// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';

const FULL_PAGE_RE = /<\s*(?:!doctype|html|head|body)\b/i;
const TITLE_RE = /<\s*title\b[^>]*>([\s\S]*?)<\/\s*title\s*>/i;
const HEAD_OPEN_RE = /<\s*head\b[^>]*>/i;
const HEAD_CLOSE_RE = /<\/\s*head\s*>/i;
const HTML_OPEN_RE = /<\s*html\b[^>]*>/i;
const MAX_TITLE_LENGTH = 300;

/** Normalize title input for storage and serialization. */
export function normalizeDocumentTitle(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.replace(/\s+/g, ' ').trim();
	if (!normalized) return null;
	return normalized.slice(0, MAX_TITLE_LENGTH);
}

/** True when a data string looks like a full HTML document/envelope rather than an editable fragment. */
export function isFullPageTitleData(data: string): boolean {
	return FULL_PAGE_RE.test(data);
}

/** Extract decoded text from the first `<title>` in a full-page HTML string. */
export function extractDocumentTitleFromHtml(data: string): string | null {
	if (!isFullPageTitleData(data)) return null;
	const match = TITLE_RE.exec(data);
	if (!match) return null;
	return normalizeDocumentTitle(decodeTitleText(match[1] ?? ''));
}

/** Insert, replace, or remove `<title>` in a full-page HTML string. Fragment data is returned unchanged. */
export function applyDocumentTitleToHtml(data: string, title: string | null): string {
	if (!isFullPageTitleData(data)) return data;

	const normalized = normalizeDocumentTitle(title);
	if (TITLE_RE.test(data)) {
		return data.replace(TITLE_RE, normalized ? `<title>${escapeTitleText(normalized)}</title>` : '');
	}
	if (!normalized) return data;

	const titleHtml = `<title>${escapeTitleText(normalized)}</title>`;
	const headOpen = HEAD_OPEN_RE.exec(data);
	if (headOpen) {
		const insertAt = headOpen.index + headOpen[0].length;
		return `${data.slice(0, insertAt)}${titleHtml}${data.slice(insertAt)}`;
	}

	const htmlOpen = HTML_OPEN_RE.exec(data);
	if (htmlOpen) {
		const insertAt = htmlOpen.index + htmlOpen[0].length;
		return `${data.slice(0, insertAt)}<head>${titleHtml}</head>${data.slice(insertAt)}`;
	}

	const headClose = HEAD_CLOSE_RE.exec(data);
	if (headClose) return `${data.slice(0, headClose.index)}${titleHtml}${data.slice(headClose.index)}`;
	return data;
}

/** Read the first heading's plain text for auto-title mode. */
export function inferDocumentTitleFromFirstHeading(editor: Editor): string | null {
	const root = editor.model.getRoot('main');
	if (!root) return null;
	for (const child of root.getChildren()) {
		if (child instanceof model.Element && /^heading[1-6]$/.test(child.name)) {
			return normalizeDocumentTitle(collectModelText(child));
		}
	}
	return null;
}

function collectModelText(node: model.Element | model.Text): string {
	if (node instanceof model.Text) return node.data;
	let out = '';
	for (const child of node.getChildren()) {
		if (child instanceof model.Text || child instanceof model.Element) out += collectModelText(child);
	}
	return out;
}

function escapeTitleText(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function decodeTitleText(value: string): string {
	return value
		.replace(/<[^>]*>/g, '')
		.replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
		.replace(/&#x([\da-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)))
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'");
}
