// SPDX-License-Identifier: MIT

import type { ParsedInlineStyleDeclaration, ParsedInlineStyleRule } from './types.js';

interface ParseCssOptions {
	readonly inlineConditionalRules: boolean;
}

export function parseCssRules(css: string, options: ParseCssOptions): ParsedInlineStyleRule[] {
	const rules: ParsedInlineStyleRule[] = [];
	parseCssInto(css, options, rules, { order: 0 });
	return rules.map((rule, order) => ({ ...rule, order }));
}

export function parseStyleAttribute(style: string): ParsedInlineStyleDeclaration[] {
	return parseDeclarations(style);
}

function parseCssInto(
	css: string,
	options: ParseCssOptions,
	rules: ParsedInlineStyleRule[],
	state: { order: number },
): void {
	const source = stripCssComments(css);
	let offset = 0;

	while (offset < source.length) {
		const open = source.indexOf('{', offset);
		if (open === -1) break;
		const selectorText = source.slice(offset, open).trim();
		const close = findMatchingBrace(source, open);
		if (close === -1) break;
		const body = source.slice(open + 1, close).trim();
		offset = close + 1;

		if (!selectorText || !body) continue;
		if (selectorText.startsWith('@')) {
			if (options.inlineConditionalRules && /^@(media|supports|container)\b/iu.test(selectorText)) {
				parseCssInto(body, options, rules, state);
			}
			continue;
		}

		const declarations = parseDeclarations(body);
		if (declarations.length === 0) continue;
		for (const selector of splitSelectors(selectorText)) {
			rules.push({ selector, declarations, order: state.order++ });
		}
	}
}

function parseDeclarations(body: string): ParsedInlineStyleDeclaration[] {
	return splitTopLevel(body, ';')
		.map(part => {
			const colon = findTopLevelSeparator(part, ':');
			if (colon <= 0) return null;
			const property = normalizeProperty(part.slice(0, colon));
			if (!property) return null;
			const parsedValue = parseDeclarationValue(part.slice(colon + 1));
			if (!parsedValue.value) return null;
			return { property, value: parsedValue.value, important: parsedValue.important };
		})
		.filter((declaration): declaration is ParsedInlineStyleDeclaration => declaration !== null);
}

function parseDeclarationValue(raw: string): { readonly value: string; readonly important: boolean } {
	const value = raw.trim();
	const match = /!important\s*$/iu.exec(value);
	if (!match) return { value, important: false };
	return { value: value.slice(0, match.index).trim(), important: true };
}

function normalizeProperty(raw: string): string {
	return raw
		.trim()
		.toLowerCase()
		.replace(/[^-a-z0-9]/gu, '');
}

function splitSelectors(selectorText: string): string[] {
	return splitTopLevel(selectorText, ',')
		.map(selector => selector.trim())
		.filter(Boolean);
}

function stripCssComments(css: string): string {
	let output = '';
	let offset = 0;
	while (offset < css.length) {
		const open = css.indexOf('/*', offset);
		if (open === -1) {
			output += css.slice(offset);
			break;
		}
		output += css.slice(offset, open);
		const close = css.indexOf('*/', open + 2);
		if (close === -1) break;
		offset = close + 2;
	}
	return output;
}

function findMatchingBrace(source: string, open: number): number {
	let depth = 0;
	let quote: string | null = null;
	for (let index = open; index < source.length; index++) {
		const character = source[index]!;
		const previous = source[index - 1];
		if (quote) {
			if (character === quote && previous !== '\\') quote = null;
			continue;
		}
		if (character === '"' || character === "'") {
			quote = character;
			continue;
		}
		if (character === '{') depth++;
		if (character === '}') {
			depth--;
			if (depth === 0) return index;
		}
	}
	return -1;
}

function splitTopLevel(value: string, delimiter: string): string[] {
	const parts: string[] = [];
	let start = 0;
	let roundDepth = 0;
	let squareDepth = 0;
	let quote: string | null = null;
	for (let index = 0; index < value.length; index++) {
		const character = value[index]!;
		const previous = value[index - 1];
		if (quote) {
			if (character === quote && previous !== '\\') quote = null;
			continue;
		}
		if (character === '"' || character === "'") {
			quote = character;
			continue;
		}
		if (character === '(') roundDepth++;
		if (character === ')') roundDepth = Math.max(0, roundDepth - 1);
		if (character === '[') squareDepth++;
		if (character === ']') squareDepth = Math.max(0, squareDepth - 1);
		if (character === delimiter && roundDepth === 0 && squareDepth === 0) {
			parts.push(value.slice(start, index));
			start = index + 1;
		}
	}
	parts.push(value.slice(start));
	return parts;
}

function findTopLevelSeparator(value: string, separator: string): number {
	let roundDepth = 0;
	let squareDepth = 0;
	let quote: string | null = null;
	for (let index = 0; index < value.length; index++) {
		const character = value[index]!;
		const previous = value[index - 1];
		if (quote) {
			if (character === quote && previous !== '\\') quote = null;
			continue;
		}
		if (character === '"' || character === "'") {
			quote = character;
			continue;
		}
		if (character === '(') roundDepth++;
		if (character === ')') roundDepth = Math.max(0, roundDepth - 1);
		if (character === '[') squareDepth++;
		if (character === ']') squareDepth = Math.max(0, squareDepth - 1);
		if (character === separator && roundDepth === 0 && squareDepth === 0) return index;
	}
	return -1;
}
