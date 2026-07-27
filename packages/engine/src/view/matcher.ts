// SPDX-License-Identifier: MIT

import ViewElement from './element.js';
import ViewText from './text.js';
import type ViewNode from './node.js';

/**
 * A consumable that tracks which parts of a view node have been "consumed"
 * during upcast/downcast conversion, preventing double-processing.
 */
export interface ViewConsumable {
	test(value: unknown): boolean;
	consume(value: unknown): void;
	revert(value: unknown): void;
}

export type MatcherNamePattern = string | RegExp | ReadonlyArray<string | RegExp>;
export type MatcherValuePattern = true | string | RegExp | ReadonlyArray<string | RegExp>;
export type MatcherKeyPattern = string | RegExp;

export interface MatcherKeyValuePattern {
	readonly key: MatcherKeyPattern;
	readonly value?: MatcherValuePattern;
}

export type MatcherAttributePattern =
	| true
	| MatcherKeyPattern
	| MatcherKeyValuePattern
	| ReadonlyArray<MatcherKeyPattern | MatcherKeyValuePattern>
	| Record<string, MatcherValuePattern | Record<string, MatcherValuePattern>>;

export type MatcherClassPattern = string | RegExp | ReadonlyArray<string | RegExp>;
export type MatcherStylePattern =
	| true
	| MatcherKeyPattern
	| MatcherKeyValuePattern
	| ReadonlyArray<MatcherKeyPattern | MatcherKeyValuePattern>
	| Record<string, MatcherValuePattern>;

export interface MatcherPattern {
	readonly name?: MatcherNamePattern;
	readonly attributes?: MatcherAttributePattern;
	readonly classes?: MatcherClassPattern;
	readonly styles?: MatcherStylePattern;
}

interface NormalizedMatcherPattern {
	readonly names: ReadonlyArray<string | RegExp> | null;
	readonly attributes: ReadonlyArray<MatcherKeyValuePattern> | true | null;
	readonly classes: ReadonlyArray<string | RegExp> | null;
	readonly styles: ReadonlyArray<MatcherKeyValuePattern> | true | null;
}

/**
 * Matches view nodes by element name, attributes, classes, styles, or a predicate.
 * Used by conversion layers that need Reference Editor-style view pattern matching.
 */
export default class Matcher {
	private readonly _patterns: NormalizedMatcherPattern[] = [];

	constructor(pattern?: MatcherPattern | ReadonlyArray<MatcherPattern>) {
		if (pattern) this.add(pattern);
	}

	/** Add one or more element patterns to this matcher. */
	add(pattern: MatcherPattern | ReadonlyArray<MatcherPattern>): void {
		const patterns = Array.isArray(pattern) ? pattern : [pattern];
		for (const item of patterns) {
			this._patterns.push(normalizePattern(item));
		}
	}

	/** Returns true when any registered pattern matches the supplied node. */
	match(node: ViewNode): boolean {
		if (!(node instanceof ViewElement)) return false;
		return this._patterns.some(pattern => matchesPattern(node, pattern));
	}

	/** Returns all nodes matched by this matcher. */
	matchAll(nodes: Iterable<ViewNode>): ViewNode[] {
		const matched: ViewNode[] = [];
		for (const node of nodes) {
			if (this.match(node)) matched.push(node);
		}
		return matched;
	}

	/**
	 * Match elements by exact name.
	 */
	static byName(name: string): (node: ViewNode) => boolean {
		return (node: ViewNode) => {
			if (!(node instanceof ViewElement)) return false;
			return node.name === name;
		};
	}

	/**
	 * Match text nodes.
	 */
	static byText(): (node: ViewNode) => boolean {
		return (node: ViewNode) => node instanceof ViewText;
	}

	/**
	 * Match all view nodes (element or text).
	 */
	static byAll(): (node: ViewNode) => boolean {
		return () => true;
	}
}

function normalizePattern(pattern: MatcherPattern): NormalizedMatcherPattern {
	let classes = normalizeNameList(pattern.classes);
	let styles = normalizeMatcherRules(pattern.styles);
	let attributes = normalizeAttributes(pattern.attributes);

	if (attributes && attributes !== true) {
		const kept: MatcherKeyValuePattern[] = [];
		for (const rule of attributes) {
			if (rule.key === 'class') {
				classes = mergePatternLists(classes, normalizeNameList(rule.value === true ? undefined : rule.value));
				continue;
			}
			if (rule.key === 'style') {
				styles = mergeMatcherRules(styles, normalizeInlineStyleRule(rule.value));
				continue;
			}
			kept.push(rule);
		}
		attributes = kept.length > 0 ? kept : null;
	}

	return {
		names: normalizeNameList(pattern.name),
		attributes,
		classes,
		styles,
	};
}

function normalizeAttributes(value: MatcherAttributePattern | undefined): ReadonlyArray<MatcherKeyValuePattern> | true | null {
	if (value === undefined) return null;
	return normalizeMatcherRules(value as MatcherStylePattern);
}

function normalizeMatcherRules(value: MatcherStylePattern | undefined): ReadonlyArray<MatcherKeyValuePattern> | true | null {
	if (value === undefined) return null;
	if (value === true) return true;
	if (typeof value === 'string' || value instanceof RegExp) return [{ key: value }];
	if (Array.isArray(value)) {
		return value.map(item =>
			typeof item === 'string' || item instanceof RegExp ? { key: item } : { key: item.key, value: item.value },
		);
	}
	return Object.entries(value).map(([key, ruleValue]) => ({ key, value: ruleValue as MatcherValuePattern }));
}

function normalizeInlineStyleRule(value: MatcherValuePattern | Record<string, MatcherValuePattern> | undefined) {
	if (value === undefined || value === true) return value === true ? true : null;
	if (typeof value === 'string') {
		const styleMap = parseStyle(value);
		return Object.entries(styleMap).map(([key, styleValue]) => ({ key, value: styleValue }));
	}
	if (value instanceof RegExp || Array.isArray(value)) return [{ key: /.*/, value: value as MatcherValuePattern }];
	return Object.entries(value).map(([key, styleValue]) => ({ key, value: styleValue }));
}

function normalizeNameList(value: MatcherNamePattern | MatcherClassPattern | MatcherValuePattern | undefined): ReadonlyArray<string | RegExp> | null {
	if (value === undefined || value === true) return null;
	if (typeof value === 'string' || value instanceof RegExp) return [value];
	if (Array.isArray(value)) return value;
	return null;
}

function mergePatternLists(
	left: ReadonlyArray<string | RegExp> | null,
	right: ReadonlyArray<string | RegExp> | null,
): ReadonlyArray<string | RegExp> | null {
	if (!left) return right;
	if (!right) return left;
	return [...left, ...right];
}

function mergeMatcherRules(
	left: ReadonlyArray<MatcherKeyValuePattern> | true | null,
	right: ReadonlyArray<MatcherKeyValuePattern> | true | null,
): ReadonlyArray<MatcherKeyValuePattern> | true | null {
	if (left === true || right === true) return true;
	if (!left) return right;
	if (!right) return left;
	return [...left, ...right];
}

function matchesPattern(element: ViewElement, pattern: NormalizedMatcherPattern): boolean {
	if (pattern.names && !matchesAnyPattern(element.name, pattern.names)) return false;
	if (!matchesAttributes(element, pattern.attributes)) return false;
	if (!matchesClasses(element, pattern.classes)) return false;
	if (!matchesStyles(element, pattern.styles)) return false;
	return true;
}

function matchesAttributes(element: ViewElement, rules: ReadonlyArray<MatcherKeyValuePattern> | true | null): boolean {
	if (!rules) return true;
	const entries = [...element.getAttributes()];
	if (rules === true) return entries.length > 0;
	return rules.every(rule => entries.some(([key, value]) => matchesKeyValue(key, value, rule)));
}

function matchesClasses(element: ViewElement, rules: ReadonlyArray<string | RegExp> | null): boolean {
	if (!rules) return true;
	const classes = (element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
	if (classes.length === 0) return false;
	return rules.every(rule => classes.some(className => matchesPatternValue(className, rule)));
}

function matchesStyles(element: ViewElement, rules: ReadonlyArray<MatcherKeyValuePattern> | true | null): boolean {
	if (!rules) return true;
	const styles = Object.entries(parseStyle(element.getAttribute('style') ?? ''));
	if (rules === true) return styles.length > 0;
	return rules.every(rule => styles.some(([key, value]) => matchesKeyValue(key, value, rule)));
}

function matchesKeyValue(key: string, value: string, rule: MatcherKeyValuePattern): boolean {
	if (!matchesPatternValue(key, rule.key)) return false;
	if (rule.value === undefined || rule.value === true) return true;
	return matchesValue(value, rule.value);
}

function matchesValue(value: string, rule: MatcherValuePattern | Record<string, MatcherValuePattern>): boolean {
	if (rule === true) return true;
	if (typeof rule === 'string' || rule instanceof RegExp || Array.isArray(rule)) {
		return matchesPatternValue(value, rule);
	}
	return false;
}

function matchesAnyPattern(value: string, patterns: ReadonlyArray<string | RegExp>): boolean {
	return patterns.some(pattern => matchesPatternValue(value, pattern));
}

function matchesPatternValue(value: string, pattern: string | RegExp | ReadonlyArray<string | RegExp>): boolean {
	if (Array.isArray(pattern)) return pattern.some(item => matchesPatternValue(value, item));
	if (pattern instanceof RegExp) return pattern.test(value);
	return value === pattern;
}

function parseStyle(style: string): Record<string, string> {
	const parsed: Record<string, string> = {};
	for (const part of splitCssDeclarations(style)) {
		const separator = part.indexOf(':');
		if (separator === -1) continue;
		const key = part.slice(0, separator).trim().toLowerCase();
		const value = part.slice(separator + 1).trim();
		if (key && value) parsed[key] = value;
	}
	for (const side of ['top', 'right', 'bottom', 'left']) {
		const key = `border-${side}`;
		if (parsed[key]) continue;
		const width = parsed[`${key}-width`];
		const styleValue = parsed[`${key}-style`];
		const color = parsed[`${key}-color`];
		if (width || styleValue || color) {
			parsed[key] = [width, styleValue, color].filter(Boolean).join(' ');
		}
	}
	return parsed;
}

function splitCssDeclarations(style: string): string[] {
	const declarations: string[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let depth = 0;
	for (let i = 0; i < style.length; i++) {
		const char = style[i]!;
		if (quote) {
			current += char;
			if (char === quote && style[i - 1] !== '\\') quote = null;
			continue;
		}
		if (char === '"' || char === "'") {
			quote = char;
			current += char;
			continue;
		}
		if (char === '(') depth++;
		else if (char === ')' && depth > 0) depth--;
		if (char === ';' && depth === 0 && !isDataUriMetadataSeparator(current)) {
			declarations.push(current);
			current = '';
			continue;
		}
		current += char;
	}
	if (current) declarations.push(current);
	return declarations;
}

function isDataUriMetadataSeparator(declarationPrefix: string): boolean {
	const separator = declarationPrefix.indexOf(':');
	if (separator < 0) return false;
	const value = declarationPrefix.slice(separator + 1).trimStart().toLowerCase();
	const dataIndex = value.lastIndexOf('data:');
	if (dataIndex < 0) return false;
	return !value.slice(dataIndex).includes(',');
}
