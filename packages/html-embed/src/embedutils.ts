// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import { HTML_EMBED_CLASS, HTML_EMBED_MARKER, HTML_EMBED_VIEW } from './constants.js';

/** Wraps arbitrary embed markup in the canonical data-view container. */
export function wrapHtmlEmbedMarkup(innerHtml: string): string {
	return `<${HTML_EMBED_VIEW} class="${HTML_EMBED_CLASS}" ${HTML_EMBED_MARKER}="true">${innerHtml}</${HTML_EMBED_VIEW}>`;
}

/** Prefixes embedded `<style>` selectors so they cannot style the host page. */
export function scopeHtmlEmbedStyleTags(html: string): string {
	return html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi, (_match, attrs: string, css: string) => {
		return `<style${attrs}>${scopeCssSelectors(css)}</style>`;
	});
}

/**
 * Sanitizes HTML embed content for preview by stripping script elements and
 * all event-handler attributes (onclick, onerror, onload, etc.).
 *
 * Uses a two-pass approach:
 * 1. Remove all `<script>` blocks (including nested / malformed).
 * 2. Strip every attribute whose name starts with `on` (case-insensitive).
 *
 * This runs in addition to the sandboxed iframe isolation so defense-in-depth
 * is maintained even if the sandbox is somehow bypassed.
 */
export function sanitizeHtmlEmbedPreview(html: string): string {
	// Pass 1: strip <script> elements (handles self-closing and content variants).
	let sanitized = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
	sanitized = sanitized.replace(/<script\b[^>]*\/?>/gi, '');

	// Pass 2: strip event-handler attributes (on*="...").
	sanitized = sanitized.replace(/\s+on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

	return sanitized;
}

export function isHtmlEmbedViewElement(element: view.ViewElement): boolean {
	return (
		element.name === HTML_EMBED_VIEW &&
		(element.getAttribute('class') ?? '').split(/\s+/).includes(HTML_EMBED_CLASS) &&
		element.getAttribute(HTML_EMBED_MARKER) === 'true'
	);
}

export function normalizeHtmlEmbedContent(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (trimmed.length === 0) return null;
	const scoped = scopeHtmlEmbedStyleTags(trimmed);
	return isCanonicalHtmlEmbedMarkup(scoped) ? scoped : wrapHtmlEmbedMarkup(scoped);
}

function scopeCssSelectors(css: string): string {
	return rewriteCssBlocks(css, true);
}

function rewriteCssBlocks(css: string, scopeSelectors: boolean): string {
	let output = '';
	let cursor = 0;

	while (cursor < css.length) {
		const open = css.indexOf('{', cursor);
		if (open === -1) {
			output += css.slice(cursor);
			break;
		}

		const close = findMatchingBrace(css, open);
		if (close === -1) {
			output += css.slice(cursor);
			break;
		}

		const preludeStart = findPreludeStart(css, cursor, open);
		output += css.slice(cursor, preludeStart);
		const prelude = css.slice(preludeStart, open).trim();
		const body = css.slice(open + 1, close);
		const lowerPrelude = prelude.toLowerCase();

		if (/^@(media|supports|container|layer)\b/.test(lowerPrelude)) {
			output += `${prelude}{${rewriteCssBlocks(body, scopeSelectors)}}`;
		} else if (!scopeSelectors || lowerPrelude.startsWith('@')) {
			output += `${prelude}{${body}}`;
		} else {
			output += `${prefixSelectorList(prelude)}{${body}}`;
		}

		cursor = close + 1;
	}

	return output;
}

function findPreludeStart(css: string, cursor: number, open: number): number {
	let index = open - 1;
	while (index >= cursor && /\s/.test(css[index]!)) index--;
	while (index >= cursor && css[index] !== '}') index--;
	return index + 1;
}

function findMatchingBrace(css: string, open: number): number {
	let depth = 0;
	let quote: '"' | "'" | null = null;
	let escaped = false;

	for (let index = open; index < css.length; index++) {
		const char = css[index]!;
		if (quote) {
			if (escaped) {
				escaped = false;
			} else if (char === '\\') {
				escaped = true;
			} else if (char === quote) {
				quote = null;
			}
			continue;
		}

		if (char === '"' || char === "'") {
			quote = char;
			continue;
		}
		if (char === '{') depth++;
		else if (char === '}') {
			depth--;
			if (depth === 0) return index;
		}
	}

	return -1;
}

function prefixSelectorList(selectorList: string): string {
	return selectorList
		.split(',')
		.map(selector => prefixSelector(selector.trim()))
		.join(', ');
}

function prefixSelector(selector: string): string {
	if (!selector || selector.startsWith(`.${HTML_EMBED_CLASS}`)) return selector;
	if (selector === ':root') return `.${HTML_EMBED_CLASS}`;
	if (selector.startsWith(':root ')) return `.${HTML_EMBED_CLASS}${selector.slice(':root'.length)}`;
	return `.${HTML_EMBED_CLASS} ${selector}`;
}

function isCanonicalHtmlEmbedMarkup(html: string): boolean {
	if (!new RegExp(`^<${HTML_EMBED_VIEW}\\b`, 'i').test(html)) return false;
	const classMatch = /\bclass\s*=\s*["']([^"']*)["']/i.exec(html);
	const hasClass = Boolean(classMatch?.[1]?.split(/\s+/).includes(HTML_EMBED_CLASS));
	const hasMarker = new RegExp(`\\b${escapeRegExp(HTML_EMBED_MARKER)}\\s*=\\s*["']true["']`, 'i').test(html);
	return hasClass && hasMarker;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
