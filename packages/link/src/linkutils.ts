// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { LINK_HREF } from './constants.js';

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:', 'skype:', 'beacon:', 'file:']);
const DOMAIN_LABEL = String.raw`[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?`;
const DOMAIN_LIKE_RE =
	new RegExp(String.raw`^(?:www\.)?${DOMAIN_LABEL}(?:\.${DOMAIN_LABEL})+(?:[:/][^\s]*)?$`, 'iu');
const AUTO_EMAIL_PATTERN = String.raw`[^\s@<>:\/?#]+@${DOMAIN_LABEL}(?:\.${DOMAIN_LABEL})+`;
const AUTO_URL_PATTERN = String.raw`(?:${AUTO_EMAIL_PATTERN}|https?:\/\/[^\s<>()]+|www\.[^\s<>()]+|${DOMAIN_LABEL}(?:\.${DOMAIN_LABEL})+(?:\/[^\s<>()]*)?)`;
const TRAILING_PUNCTUATION_RE = /[.,!?;:]+$/;
const EMAIL_ADDRESS_RE = /^[^\s@<>:\/?#]+@[^\s@<>:\/?#]+\.[^\s@<>]+$/u;
const PHONE_NUMBER_RE = /^\+?[\d\s().-]+$/;
const UNSAFE_PROTOCOLS = new Set(['javascript:', 'vbscript:', 'data:']);

export interface TextRangeEntry {
	readonly text: model.Text;
	readonly rangeText: string;
	readonly range: model.Range;
}

export interface LinkTextMatch {
	readonly token: string;
	readonly href: string;
	readonly startOffset: number;
	readonly endOffset: number;
}

export function normalizeLinkHref(
	value: unknown,
	options: { autolink?: boolean; allowedProtocols?: readonly string[] } = {},
): string | null {
	if (typeof value !== 'string') return null;
	let href = value.trim();
	if (!href || href.length > 2048 || /[\u0000-\u001f\u007f]/.test(href)) return null;
	href = href.replace(TRAILING_PUNCTUATION_RE, '');
	if (!href) return null;

	if (href.startsWith('#')) {
		return normalizeHashHref(href);
	}
	if (href.startsWith('//')) {
		return isSafeProtocolRelativeHref(href) ? href : null;
	}
	if (href.startsWith('/')) {
		return href;
	}
	if (href.startsWith('./') || href.startsWith('../')) {
		return href;
	}

	if (EMAIL_ADDRESS_RE.test(href)) {
		return `mailto:${href}`;
	}

	const telephoneHref = normalizeTelephoneHref(href);
	if (telephoneHref) {
		return telephoneHref;
	}

	const colon = href.indexOf(':');
	if (colon > 0 && isProtocolColon(href, colon)) {
		const protocol = href.slice(0, colon + 1).toLowerCase();
		const allowedProtocols = new Set([
			...SAFE_PROTOCOLS,
			...normalizeAllowedLinkProtocols(options.allowedProtocols),
		]);
		if (!allowedProtocols.has(protocol)) return null;
		try {
			if (protocol === 'http:' || protocol === 'https:') {
				const parsed = new URL(href);
				return parsed.pathname === '/' && !parsed.search && !parsed.hash ? parsed.origin : parsed.href;
			}
		} catch {
			return null;
		}
		return href;
	}

	if (href.startsWith('www.') || (options.autolink && DOMAIN_LIKE_RE.test(href)) || DOMAIN_LIKE_RE.test(href)) {
		return `https://${href}`;
	}

	if (!options.autolink && isSafeRelativeHref(href)) {
		return href;
	}

	return null;
}

/**
 * Converts a same-origin absolute HTTP(S) URL to a path relative to the
 * document base. Cross-origin and non-HTTP(S) URLs are returned unchanged.
 */
export function toRelativeLinkHref(value: string, documentBaseUrl: string): string {
	try {
		const base = new URL(documentBaseUrl);
		const target = new URL(value, base);
		if (!/^https?:$/.test(base.protocol) || !/^https?:$/.test(target.protocol)) return value;
		if (target.origin !== base.origin || target.username || target.password) return value;

		const baseDirectoryPath = base.pathname.endsWith('/')
			? base.pathname
			: base.pathname.slice(0, base.pathname.lastIndexOf('/') + 1);
		const from = pathSegments(baseDirectoryPath);
		const to = pathSegments(target.pathname);
		let common = 0;
		while (common < from.length && common < to.length && from[common] === to[common]) common++;
		// `/path1` is a file-like target while `/path1/` is the base directory.
		// Keeping the final shared segment would incorrectly produce only `?x`
		// and therefore resolve to `/path1/?x`.
		if (!target.pathname.endsWith('/') && common === to.length && common > 0) common--;

		const upward = '../'.repeat(from.length - common);
		const downward = to.slice(common).join('/');
		let relativePath = `${upward}${downward}`;
		if (target.pathname.endsWith('/') && relativePath && !relativePath.endsWith('/')) relativePath += '/';
		if (!relativePath) relativePath = './';
		return `${relativePath}${target.search}${target.hash}`;
	} catch {
		return value;
	}
}

function pathSegments(pathname: string): string[] {
	return pathname.split('/').filter(Boolean);
}

export function normalizeAllowedLinkProtocols(...values: readonly unknown[]): readonly string[] {
	const protocols = new Set<string>();

	for (const value of values) {
		for (const token of readProtocolTokens(value)) {
			for (const protocol of expandProtocolToken(token)) {
				if (!UNSAFE_PROTOCOLS.has(protocol)) protocols.add(protocol);
			}
		}
	}

	return [...protocols];
}

export function findAutolinkTokenBeforeSpace(
	textBeforeCaret: string,
	options: { allowedProtocols?: readonly string[] } = {},
): LinkTextMatch | null {
	if (!/\s$/.test(textBeforeCaret)) return null;
	const body = textBeforeCaret.slice(0, -1);
	const lastToken = body.match(/\S+$/)?.[0];
	if (!lastToken) return null;
	const match = createAutolinkUrlRegExp(options.allowedProtocols, false).exec(lastToken);
	if (!match) return null;
	const rawToken = match[0].replace(TRAILING_PUNCTUATION_RE, '');
	const href = normalizeLinkHref(rawToken, { autolink: true, allowedProtocols: options.allowedProtocols });
	if (!href) return null;
	const tokenEnd = body.length - (lastToken.length - match.index - rawToken.length);
	const startOffset = tokenEnd - rawToken.length;
	const endOffset = tokenEnd;
	return { token: rawToken, href, startOffset, endOffset };
}

export function findAutolinkTokensInText(
	text: string,
	options: { allowedProtocols?: readonly string[] } = {},
): LinkTextMatch[] {
	const matches: LinkTextMatch[] = [];
	const autoUrlGlobalRe = createAutolinkUrlRegExp(options.allowedProtocols, true);
	for (let match = autoUrlGlobalRe.exec(text); match; match = autoUrlGlobalRe.exec(text)) {
		const rawToken = match[0].replace(TRAILING_PUNCTUATION_RE, '');
		const href = normalizeLinkHref(rawToken, { autolink: true, allowedProtocols: options.allowedProtocols });
		if (!href) continue;
		matches.push({
			token: rawToken,
			href,
			startOffset: match.index,
			endOffset: match.index + rawToken.length,
		});
	}
	return matches;
}

function normalizeTelephoneHref(value: string): string | null {
	if (!PHONE_NUMBER_RE.test(value)) return null;
	if ((value.match(/\+/g) ?? []).length > 1 || (value.includes('+') && !value.trim().startsWith('+'))) return null;

	const normalized = value.replace(/[^\d+]/g, '');
	const digits = normalized.startsWith('+') ? normalized.slice(1) : normalized;
	if (digits.length < 10 || digits.length > 15) return null;
	if (!/^\d+$/.test(digits)) return null;

	return `tel:${normalized}`;
}

function readProtocolTokens(value: unknown): string[] {
	if (Array.isArray(value)) return value.flatMap(readProtocolTokens);
	if (typeof value !== 'string') return [];
	return value
		.split(/[\s,|]+/)
		.map(token => token.trim())
		.filter(Boolean);
}

function expandProtocolToken(token: string): string[] {
	const normalized = token.trim().toLowerCase().replace(/:$/, '');
	if (!normalized) return [];

	if (/^[a-z][a-z0-9+.-]*s\?$/.test(normalized)) {
		const withoutOptionalS = `${normalized.slice(0, -2)}:`;
		const withOptionalS = `${normalized.slice(0, -1)}:`;
		return [withoutOptionalS, withOptionalS].filter(isValidProtocol);
	}

	const protocol = `${normalized}:`;
	return isValidProtocol(protocol) ? [protocol] : [];
}

function isValidProtocol(protocol: string): boolean {
	return /^[a-z][a-z0-9+.-]*:$/.test(protocol);
}

function isProtocolColon(value: string, colonIndex: number): boolean {
	const firstRelativeDelimiter = Math.min(
		...['/', '?', '#']
			.map(delimiter => value.indexOf(delimiter))
			.filter(index => index !== -1),
		Number.POSITIVE_INFINITY,
	);
	return colonIndex < firstRelativeDelimiter;
}

function isSafeRelativeHref(value: string): boolean {
	if (/[\s<>]/.test(value)) return false;
	if (/^[a-z][a-z0-9+.-]*$/i.test(value)) return true;
	return /^[^:/?#][^\s<>]*$/u.test(value);
}

function isSafeProtocolRelativeHref(value: string): boolean {
	if (!/^\/\/[^\s<>/][^\s<>]*$/u.test(value)) return false;
	try {
		const parsed = new URL(`https:${value}`);
		return parsed.protocol === 'https:' && parsed.host.length > 0;
	} catch {
		return false;
	}
}

function createAutolinkUrlRegExp(allowedProtocols: readonly string[] | undefined, global: boolean): RegExp {
	const customProtocolPattern = normalizeAllowedLinkProtocols(allowedProtocols)
		.map(protocol => protocol.slice(0, -1))
		.filter(protocol => protocol !== 'http' && protocol !== 'https')
		.map(escapeRegExp)
		.join('|');
	const customUrlPattern = customProtocolPattern ? `(?:${customProtocolPattern}):[^\\s<>()]+|` : '';
	return new RegExp(`(?:${customUrlPattern}${AUTO_URL_PATTERN})`, `${global ? 'g' : ''}iu`);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function collectTextBeforePosition(position: model.Position): string | null {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return null;
	let out = '';
	for (const child of parent.getChildren()) {
		const childStart = child.startOffset ?? 0;
		if (childStart >= position.offset) break;
		if (child instanceof model.Text) {
			const take = Math.min(child.data.length, Math.max(0, position.offset - childStart));
			out += child.data.slice(0, take);
		} else if (child instanceof model.Element) {
			const take = Math.min(child.offsetSize, Math.max(0, position.offset - childStart));
			out += '\n'.repeat(take);
		}
	}
	return out;
}

export function getNonCodeTextRanges(selection: model.Selection): model.Range[] {
	const ranges: model.Range[] = [];
	for (const range of selection.getRanges()) {
		for (const entry of getTextRangeEntries(range)) {
			if (!isCodeText(entry.text)) ranges.push(entry.range);
		}
	}
	return ranges;
}

export function getNonCodeTextRangesWithoutBoundaryWhitespace(selection: model.Selection): model.Range[] {
	const ranges: model.Range[] = [];

	for (const range of selection.getRanges()) {
		const entries = getTextRangeEntries(range).filter(entry => !isCodeText(entry.text));
		let first = -1;
		let last = -1;
		let leadingTrim = 0;
		let trailingTrim = 0;

		for (let i = 0; i < entries.length; i++) {
			const data = entries[i]!.rangeText;
			const trim = data.match(/^\s*/)?.[0].length ?? 0;
			if (trim < data.length) {
				first = i;
				leadingTrim = trim;
				break;
			}
		}

		for (let i = entries.length - 1; i >= 0; i--) {
			const data = entries[i]!.rangeText;
			const trim = data.match(/\s*$/)?.[0].length ?? 0;
			if (trim < data.length) {
				last = i;
				trailingTrim = trim;
				break;
			}
		}

		if (first === -1 || last === -1 || first > last) continue;

		for (let i = first; i <= last; i++) {
			const entry = entries[i]!;
			const start = i === first ? entry.range.start.getShiftedBy(leadingTrim) : entry.range.start;
			const end = i === last ? entry.range.end.getShiftedBy(-trailingTrim) : entry.range.end;
			if (start.isBefore(end)) ranges.push(new model.Range(start, end));
		}
	}

	return ranges;
}

export function getTextRangeEntries(range: model.Range): TextRangeEntry[] {
	const entries: TextRangeEntry[] = [];
	try {
		for (const step of range.getWalker()) {
			if (step.type === 'text') {
				entries.push({
					text: step.item.textNode,
					rangeText: step.item.data,
					range: new model.Range(step.previousPosition, step.nextPosition),
				});
			}
		}
	} catch {
		const node = range.start.nodeAfter ?? range.start.nodeBefore;
		if (node instanceof model.Text) {
			entries.push({ text: node, rangeText: node.data, range: model.Range.createOn(node) });
		}
	}
	return entries;
}

export function selectionHasNonCodeText(selection: model.Selection): boolean {
	for (const range of selection.getRanges()) {
		for (const entry of getTextRangeEntries(range)) {
			if (!isCodeText(entry.text)) return true;
		}
	}
	return false;
}

export function commonLinkHref(selection: model.Selection): string | null {
	if (selection.isCollapsed) {
		const explicit = selection.getAttribute(LINK_HREF);
		if (typeof explicit === 'string') return explicit;
		const text = textAtCollapsedPosition(selection.getFirstPosition());
		const href = text?.getAttribute(LINK_HREF);
		return typeof href === 'string' ? href : null;
	}

	let saw = false;
	let common: string | null = null;
	const checkedRanges: model.Range[] = [];
	for (const range of selection.getRanges()) {
		for (const entry of getTextRangeEntries(range)) {
			if (isCodeText(entry.text)) continue;
			const href = entry.text.getAttribute(LINK_HREF);
			if (typeof href !== 'string') continue;
			const linkRange = getContiguousAttributeRange(entry.text, LINK_HREF, href);
			if (checkedRanges.some(checked => checked.isEqual(linkRange))) continue;
			checkedRanges.push(linkRange);
			if (!selectionContainsRange(selection, linkRange)) return null;
			if (!saw) {
				saw = true;
				common = href;
			} else if (common !== href) {
				return null;
			}
		}
	}
	return saw ? common : null;
}

function selectionContainsRange(selection: model.Selection, target: model.Range): boolean {
	for (const range of selection.getRanges()) {
		if (range.containsRange(target)) return true;
	}
	return false;
}

function getContiguousAttributeRange(text: model.Text, key: string, value: unknown): model.Range {
	const parent = text.parent;
	const index = text.index;
	if (!parent || index === null) return model.Range.createOn(text);

	let first = text;
	for (let i = index - 1; i >= 0; i--) {
		const child = parent.getChild(i);
		if (!(child instanceof model.Text) || child.getAttribute(key) !== value) break;
		first = child;
	}

	let last = text;
	for (let i = index + 1; i < parent.childCount; i++) {
		const child = parent.getChild(i);
		if (!(child instanceof model.Text) || child.getAttribute(key) !== value) break;
		last = child;
	}

	const startOffset = first.startOffset;
	const endOffset = last.endOffset;
	if (startOffset === null || endOffset === null) return model.Range.createOn(text);
	return new model.Range(
		model.Position.fromParentAndOffset(parent, startOffset),
		model.Position.fromParentAndOffset(parent, endOffset),
	);
}

export function textAtCollapsedPosition(position: model.Position | null): model.Text | null {
	if (!position) return null;
	if (position.textNode instanceof model.Text) return position.textNode;
	if (position.nodeBefore instanceof model.Text) return position.nodeBefore;
	if (position.nodeAfter instanceof model.Text) return position.nodeAfter;
	return null;
}

export function isCollapsedSelectionInCode(selection: model.Selection): boolean {
	if (!selection.isCollapsed) return false;
	const explicit = selection.getAttribute('code');
	if (explicit !== undefined) return explicit === true;
	const text = textAtCollapsedPosition(selection.getFirstPosition());
	return !!text && isCodeText(text);
}

export function isCodeText(text: model.Text): boolean {
	return text.getAttribute('code') === true;
}

export function normalizeHashHref(href: string): string | null {
	const id = href.slice(1).trim();
	if (/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(id)) return `#${id}`;
	if (!/^![^\s<>"'\u0000-\u001f\u007f]{1,511}$/.test(id)) return null;
	return `#${id}`;
}

export function findBlockAtSelection(selection: model.Selection): model.Element | null {
	let current: model.Element | model.DocumentFragment | null | undefined = selection.getFirstPosition()?.parent;
	while (current) {
		if (current instanceof model.Element && current.name !== '$root') return current;
		current = current.parent as model.Element | model.DocumentFragment | null | undefined;
	}
	return null;
}
