// SPDX-License-Identifier: MIT

const FONT_SIZE_KEYWORDS = new Map<number, string>([
	[1, 'x-small'],
	[2, 'small'],
	[3, 'medium'],
	[4, 'large'],
	[5, 'x-large'],
	[6, 'xx-large'],
	[7, 'xxx-large'],
]);

const DEFAULT_LEGACY_FONT_SIZE = 3;

/**
 * Normalizes legacy inline HTML shapes that repeatedly pasted Office content
 * tends to amplify: legacy `<font>` tags and one-child nested spans carrying
 * overlapping style declarations.
 */
export function normalizeLegacyInlineHtml(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	convertLegacyFontElements(body, doc);
	collapseNestedStyleSpans(body);
	mergeAdjacentEquivalentSpans(body);

	return body.innerHTML;
}

function convertLegacyFontElements(root: HTMLElement, doc: Document): void {
	for (const font of [...root.querySelectorAll('font')]) {
		const span = doc.createElement('span');
		const style = mergeStyleAttributes(font.getAttribute('style') ?? '', legacyFontStyle(font));
		if (style) span.setAttribute('style', style);

		for (const attr of [...font.attributes]) {
			const name = attr.name.toLowerCase();
			if (name === 'size' || name === 'face' || name === 'color' || name === 'style') continue;
			span.setAttribute(attr.name, attr.value);
		}

		while (font.firstChild) span.appendChild(font.firstChild);
		font.replaceWith(span);
	}
}

function legacyFontStyle(font: Element): string {
	const declarations: string[] = [];
	const size = normalizeLegacyFontSize(font.getAttribute('size'));
	const face = font.getAttribute('face')?.trim();
	const color = font.getAttribute('color')?.trim();

	if (size) declarations.push(`font-size:${size}`);
	if (face) declarations.push(`font-family:${face}`);
	if (color) declarations.push(`color:${color}`);

	return declarations.join(';');
}

function normalizeLegacyFontSize(raw: string | null): string | null {
	const value = raw?.trim();
	if (!value) return null;

	let numeric: number | null = null;
	const relative = /^([+-])\s*(\d+)$/.exec(value);
	if (relative) {
		const delta = Number(relative[2]);
		numeric = DEFAULT_LEGACY_FONT_SIZE + (relative[1] === '-' ? -delta : delta);
	} else if (/^\d+$/.test(value)) {
		numeric = Number(value);
	}
	if (numeric === null || !Number.isFinite(numeric)) return null;
	const clamped = Math.max(1, Math.min(7, Math.trunc(numeric)));
	return FONT_SIZE_KEYWORDS.get(clamped) ?? null;
}

function collapseNestedStyleSpans(root: HTMLElement): void {
	let changed = true;
	while (changed) {
		changed = false;
		for (const span of [...root.querySelectorAll('span')]) {
			if (span.childNodes.length !== 1) continue;
			const onlyChild = span.firstElementChild;
			if (!onlyChild || onlyChild.tagName.toLowerCase() !== 'span' || span.firstChild !== onlyChild) continue;

			const child = onlyChild as HTMLElement;
			mergeAttributesIntoParent(span as HTMLElement, child);
			while (child.firstChild) span.insertBefore(child.firstChild, child);
			child.remove();
			changed = true;
		}
	}
}

function mergeAdjacentEquivalentSpans(root: HTMLElement): void {
	let changed = true;
	while (changed) {
		changed = false;
		for (const span of [...root.querySelectorAll('span')]) {
			const next = span.nextSibling;
			if (!(next instanceof HTMLElement) || next.tagName.toLowerCase() !== 'span') continue;
			if (!haveSameAttributes(span, next)) continue;
			while (next.firstChild) span.appendChild(next.firstChild);
			next.remove();
			changed = true;
		}
	}
}

function mergeAttributesIntoParent(parent: HTMLElement, child: HTMLElement): void {
	const mergedStyle = mergeStyleAttributes(parent.getAttribute('style') ?? '', child.getAttribute('style') ?? '');
	if (mergedStyle) parent.setAttribute('style', mergedStyle);
	else parent.removeAttribute('style');

	const classes = mergeTokenAttributes(parent.getAttribute('class'), child.getAttribute('class'));
	if (classes) parent.setAttribute('class', classes);
	else if (parent.hasAttribute('class') || child.hasAttribute('class')) parent.removeAttribute('class');

	for (const attr of [...child.attributes]) {
		if (attr.name === 'style' || attr.name === 'class') continue;
		parent.setAttribute(attr.name, attr.value);
	}
}

function mergeStyleAttributes(parentStyle: string, childStyle: string): string {
	const declarations = new Map<string, string>();
	for (const [property, value] of parseStyle(parentStyle)) declarations.set(property, value);
	for (const [property, value] of parseStyle(childStyle)) declarations.set(property, value);
	return [...declarations].map(([property, value]) => `${property}:${value}`).join(';');
}

function parseStyle(style: string): Array<[string, string]> {
	const parsed: Array<[string, string]> = [];
	for (const declaration of splitCssDeclarations(style)) {
		const colon = declaration.indexOf(':');
		if (colon <= 0) continue;
		const property = declaration.slice(0, colon).trim().toLowerCase();
		const value = declaration.slice(colon + 1).trim();
		if (!property || !value) continue;
		parsed.push([property, value]);
	}
	return parsed;
}

function splitCssDeclarations(style: string): string[] {
	const parts: string[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let depth = 0;

	for (let i = 0; i < style.length; i++) {
		const char = style[i]!;
		current += char;
		if (quote) {
			if (char === quote && style[i - 1] !== '\\') quote = null;
			continue;
		}
		if (char === '"' || char === "'") quote = char;
		else if (char === '(') depth++;
		else if (char === ')') depth = Math.max(0, depth - 1);
		else if (char === ';' && depth === 0) {
			parts.push(current.slice(0, -1).trim());
			current = '';
		}
	}
	if (current.trim()) parts.push(current.trim());
	return parts;
}

function mergeTokenAttributes(left: string | null, right: string | null): string {
	const tokens = new Set<string>();
	for (const source of [left, right]) {
		for (const token of (source ?? '').split(/\s+/)) {
			if (token) tokens.add(token);
		}
	}
	return [...tokens].join(' ');
}

function haveSameAttributes(left: Element, right: Element): boolean {
	if (left.attributes.length !== right.attributes.length) return false;
	for (const attr of [...left.attributes]) {
		if (right.getAttribute(attr.name) !== attr.value) return false;
	}
	return true;
}
