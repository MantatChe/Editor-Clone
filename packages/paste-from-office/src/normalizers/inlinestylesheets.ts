// SPDX-License-Identifier: MIT

import { isUnsafeCssValue } from '@editor-clone/utils';

interface SimpleCssRule {
	readonly selector: string;
	readonly declarations: string;
}

/** Inlines simple Office stylesheet rules (`p`, `.Class`, `p.Class`) before style elements are stripped. */
export function inlineStylesheets(html: string): string {
	if (typeof DOMParser === 'undefined' || !html) return html;
	const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
	const body = doc.body;
	if (!body) return html;

	const rules = [...body.querySelectorAll('style')]
		.flatMap(style => parseSimpleCssRules(style.textContent ?? ''))
		.filter(rule => isSupportedSimpleSelector(rule.selector));

	for (const rule of rules) {
		for (const element of [...body.querySelectorAll<HTMLElement>(selectorToQuery(rule.selector))]) {
			element.setAttribute('style', mergeStyleAttributes(element.getAttribute('style') ?? '', rule.declarations));
		}
	}

	return body.innerHTML;
}

function parseSimpleCssRules(css: string): SimpleCssRule[] {
	const rules: SimpleCssRule[] = [];
	for (const match of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
		const declarations = sanitizeDeclarations(match[2] ?? '');
		if (!declarations) continue;
		for (const selector of (match[1] ?? '').split(',')) {
			const normalized = selector.trim();
			if (normalized) rules.push({ selector: normalized, declarations });
		}
	}
	return rules;
}

function isSupportedSimpleSelector(selector: string): boolean {
	return /^(?:[a-z][\w-]*|\.[\w-]+|[a-z][\w-]*\.[\w-]+)$/i.test(selector);
}

function selectorToQuery(selector: string): string {
	return selector.replace(/([.#])([A-Za-z_][\w-]*)/g, (_match, prefix: string, name: string) => {
		return `${prefix}${cssEscape(name)}`;
	});
}

function cssEscape(value: string): string {
	const globalCss = globalThis as typeof globalThis & { CSS?: { escape?: (value: string) => string } };
	return typeof globalCss.CSS?.escape === 'function' ? globalCss.CSS.escape(value) : escapeCssIdentifier(value);
}

function sanitizeDeclarations(style: string): string {
	return splitCssDeclarations(style)
		.map(declaration => {
			const separator = declaration.indexOf(':');
			if (separator <= 0) return null;
			const property = declaration.slice(0, separator).trim().toLowerCase();
			const value = declaration.slice(separator + 1).trim();
			if (!property || !value || /^mso-/i.test(property)) return null;
			if (isUnsafeCssValue(value)) {
				return null;
			}
			return `${property}:${value}`;
		})
		.filter((declaration): declaration is string => Boolean(declaration))
		.join(';');
}

function mergeStyleAttributes(left: string, right: string): string {
	const declarations = new Map<string, string>();
	for (const declaration of [...splitCssDeclarations(left), ...splitCssDeclarations(right)]) {
		const separator = declaration.indexOf(':');
		if (separator <= 0) continue;
		const property = declaration.slice(0, separator).trim().toLowerCase();
		const value = declaration.slice(separator + 1).trim();
		if (property && value) declarations.set(property, value);
	}
	return [...declarations.entries()].map(([property, value]) => `${property}:${value}`).join(';');
}

function splitCssDeclarations(style: string): string[] {
	const declarations: string[] = [];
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
			declarations.push(current.slice(0, -1).trim());
			current = '';
		}
	}
	if (current.trim()) declarations.push(current.trim());
	return declarations;
}

function escapeCssIdentifier(value: string): string {
	return value.replace(/[^A-Za-z0-9_-]/g, char => `\\${char}`);
}
