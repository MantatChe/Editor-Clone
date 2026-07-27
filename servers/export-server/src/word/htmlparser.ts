// SPDX-License-Identifier: MIT

export type HtmlNode = HtmlElement | HtmlText;

export interface HtmlElement {
	readonly type: 'element';
	readonly name: string;
	readonly attributes: Readonly<Record<string, string>>;
	readonly children: HtmlNode[];
}

export interface HtmlText {
	readonly type: 'text';
	readonly text: string;
}

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source']);

export function parseHtmlFragment(html: string): HtmlElement {
	const root: HtmlElement = { type: 'element', name: 'root', attributes: {}, children: [] };
	const stack: HtmlElement[] = [root];
	const tokenRe = /<!--[^]*?-->|<!\[CDATA\[[^]*?\]\]>|<[^>]+>|[^<]+/gu;
	for (const match of html.matchAll(tokenRe)) {
		const token = match[0];
		if (!token || token.startsWith('<!--')) continue;
		if (token.startsWith('<![CDATA[')) {
			appendText(stack, token.slice(9, -3));
			continue;
		}
		if (token.startsWith('</')) {
			const name = normalizeTagName(token.slice(2, -1));
			closeElement(stack, name);
			continue;
		}
		if (token.startsWith('<')) {
			const element = parseElementToken(token);
			if (!element) continue;
			stack[stack.length - 1]!.children.push(element);
			if (!VOID_ELEMENTS.has(element.name) && !/\/\s*>$/u.test(token)) stack.push(element);
			continue;
		}
		appendText(stack, decodeHtmlEntities(token));
	}
	return root;
}

function parseElementToken(token: string): HtmlElement | null {
	const inner = token.replace(/^</u, '').replace(/\/?>$/u, '').trim();
	if (!inner || inner.startsWith('!')) return null;
	const firstSpace = inner.search(/\s/u);
	const rawName = firstSpace === -1 ? inner : inner.slice(0, firstSpace);
	const name = normalizeTagName(rawName);
	if (!name) return null;
	const attrSource = firstSpace === -1 ? '' : inner.slice(firstSpace + 1);
	return { type: 'element', name, attributes: parseAttributes(attrSource), children: [] };
}

function parseAttributes(source: string): Record<string, string> {
	const attrs: Record<string, string> = {};
	const attrRe = /([A-Za-z_:][-A-Za-z0-9_:.]*)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu;
	for (const match of source.matchAll(attrRe)) {
		const name = match[1]?.toLowerCase();
		if (!name) continue;
		attrs[name] = decodeHtmlEntities(match[3] ?? match[4] ?? match[5] ?? '');
	}
	return attrs;
}

function appendText(stack: HtmlElement[], text: string): void {
	if (!text) return;
	stack[stack.length - 1]!.children.push({ type: 'text', text });
}

function closeElement(stack: HtmlElement[], name: string): void {
	for (let index = stack.length - 1; index > 0; index--) {
		if (stack[index]!.name === name) {
			stack.length = index;
			return;
		}
	}
}

function normalizeTagName(raw: string): string {
	return (
		raw
			.trim()
			.split(/\s/u)[0]
			?.toLowerCase()
			.replace(/[^a-z0-9:-]/gu, '') ?? ''
	);
}

export function decodeHtmlEntities(value: string): string {
	return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/giu, (_all, entity: string) => {
		const lower = entity.toLowerCase();
		if (lower === 'amp') return '&';
		if (lower === 'lt') return '<';
		if (lower === 'gt') return '>';
		if (lower === 'quot') return '"';
		if (lower === 'apos') return "'";
		if (lower === 'nbsp') return ' ';
		if (lower.startsWith('#x')) return safeCodePoint(Number.parseInt(lower.slice(2), 16));
		if (lower.startsWith('#')) return safeCodePoint(Number.parseInt(lower.slice(1), 10));
		return _all;
	});
}

function safeCodePoint(value: number): string {
	return Number.isFinite(value) && value > 0 ? String.fromCodePoint(value) : '';
}
