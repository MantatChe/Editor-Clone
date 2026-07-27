// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { normalizeStyleDefinitions, type StyleDefinition } from './styleconfig.js';
import { normalizeClassList } from './styleutils.js';

const IMPORTABLE_ELEMENTS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'table', 'ul', 'ol']);
const SIMPLE_CLASS_SELECTOR = /^(?:(p|h[1-6]|blockquote|table|ul|ol))?((?:\.[A-Za-z_][A-Za-z0-9_-]*)+)$/u;
const STYLE_NAME_MAX_LENGTH = 64;
const FETCH_TIMEOUT_MS = 5000;
const DIAGNOSTICS = new WeakMap<Editor, StyleImportCssDiagnostics>();

export interface StyleImportCssConfig {
	/** CSS text, or an array of CSS texts, to inspect for style selectors. */
	readonly cssText?: string | readonly string[];
	/** Same-origin or CORS-enabled stylesheet URLs fetched before Style UI initialization. */
	readonly urls?: string | readonly string[];
	/** Existing CSSOM stylesheets to inspect. Cross-origin cssRules access is skipped safely. */
	readonly styleSheets?: readonly CSSStyleSheet[];
	/** Append imports to configured definitions. Defaults to true (`importcss_append`). */
	readonly append?: boolean;
	/** Optional selector allow-filter. */
	readonly selectorFilter?: string | RegExp | ((selector: string) => boolean);
}

export interface StyleImportCssDiagnostics {
	readonly configured: boolean;
	readonly append: boolean;
	readonly sourceCount: number;
	readonly importedCount: number;
	readonly skippedSelectors: number;
	readonly failedUrls: readonly string[];
}

export interface ImportedStyleResolution {
	readonly definitions: readonly StyleDefinition[];
	readonly diagnostics: StyleImportCssDiagnostics;
}

/**
 * Resolves imported CSS before the Style UI initializes. TinyMCE-compatible
 * `content_css`, `importcss`, and `importcss_append` aliases are accepted.
 */
export async function resolveImportedStyleDefinitions(
	editor: Editor,
	baseDefinitions: readonly StyleDefinition[],
): Promise<ImportedStyleResolution> {
	const options = readImportOptions(editor);
	const cssSources = [...options.cssTexts];
	const failedUrls: string[] = [];

	for (const sheet of options.styleSheets) {
		const text = readStyleSheetText(sheet);
		if (text) cssSources.push(text);
	}

	for (const url of options.urls) {
		const text = await fetchStyleSheet(url);
		if (text === null) failedUrls.push(url);
		else cssSources.push(text);
	}

	const parsed = importDefinitionsFromCss(cssSources, options.selectorFilter, baseDefinitions);
	const imported = parsed.definitions;
	const definitions = options.append
		? normalizeStyleDefinitions([...baseDefinitions, ...imported])
		: normalizeStyleDefinitions(imported);
	const diagnostics: StyleImportCssDiagnostics = Object.freeze({
		configured: options.configured,
		append: options.append,
		sourceCount: cssSources.length,
		importedCount: imported.length,
		skippedSelectors: parsed.skippedSelectors,
		failedUrls: Object.freeze(failedUrls),
	});
	DIAGNOSTICS.set(editor, diagnostics);
	return { definitions, diagnostics };
}

export function getStyleImportCssDiagnostics(editor: Editor): StyleImportCssDiagnostics {
	return (
		DIAGNOSTICS.get(editor) ??
		Object.freeze({
			configured: false,
			append: true,
			sourceCount: 0,
			importedCount: 0,
			skippedSelectors: 0,
			failedUrls: Object.freeze([]),
		})
	);
}

/** Converts safe, simple block class selectors into named style definitions. */
export function importStyleDefinitionsFromCss(
	cssText: string | readonly string[],
	options: {
		readonly existing?: readonly StyleDefinition[];
		readonly selectorFilter?: StyleImportCssConfig['selectorFilter'];
	} = {},
): StyleDefinition[] {
	const sources = typeof cssText === 'string' ? [cssText] : [...cssText];
	return importDefinitionsFromCss(sources, options.selectorFilter, options.existing ?? []).definitions;
}

function importDefinitionsFromCss(
	sources: readonly string[],
	filter: StyleImportCssConfig['selectorFilter'],
	existing: readonly StyleDefinition[],
): { definitions: StyleDefinition[]; skippedSelectors: number } {
	const definitions: StyleDefinition[] = [];
	const names = new Set(existing.map(definition => definition.name));
	const signatures = new Set(existing.map(definition => definitionSignature(definition.element, definition.classes)));
	let skippedSelectors = 0;

	for (const cssText of sources) {
		for (const selector of collectStyleRuleSelectors(cssText)) {
			if (!selectorPassesFilter(selector, filter)) {
				skippedSelectors++;
				continue;
			}
			const parsed = parseImportableSelector(selector);
			if (!parsed) {
				skippedSelectors++;
				continue;
			}
			const signature = definitionSignature(parsed.element, parsed.classes);
			if (signatures.has(signature)) continue;
			const name = uniqueDefinitionName(parsed.classes.join('-'), parsed.element, names);
			const definition: StyleDefinition = {
				name,
				element: parsed.element,
				classes: parsed.classes,
				label: classesToLabel(parsed.classes),
			};
			definitions.push(definition);
			names.add(name);
			signatures.add(signature);
		}
	}
	return { definitions, skippedSelectors };
}

function readImportOptions(editor: Editor): {
	readonly configured: boolean;
	readonly append: boolean;
	readonly cssTexts: string[];
	readonly urls: string[];
	readonly styleSheets: CSSStyleSheet[];
	readonly selectorFilter: StyleImportCssConfig['selectorFilter'];
} {
	const nested = editor.config.get('style.importCss');
	const alias = editor.config.get('importcss');
	const raw = toImportRecord(nested) ?? toImportRecord(alias);
	const cssTexts = normalizeStrings(raw?.cssText ?? (typeof nested === 'string' || Array.isArray(nested) ? nested : alias));
	const urls = uniqueStrings([
		...normalizeStrings(raw?.urls),
		...normalizeStrings(editor.config.get('content_css'), true),
	]);
	const styleSheets = Array.isArray(raw?.styleSheets)
		? raw.styleSheets.filter((value): value is CSSStyleSheet => isStyleSheetLike(value))
		: [];
	const append =
		typeof raw?.append === 'boolean'
			? raw.append
			: typeof editor.config.get('importcss_append') === 'boolean'
				? (editor.config.get('importcss_append') as boolean)
				: true;
	const selectorFilter =
		isSelectorFilter(raw?.selectorFilter)
			? raw.selectorFilter
			: isSelectorFilter(editor.config.get('importcss_selector_filter'))
				? (editor.config.get('importcss_selector_filter') as StyleImportCssConfig['selectorFilter'])
				: undefined;
	return {
		configured: cssTexts.length > 0 || urls.length > 0 || styleSheets.length > 0,
		append,
		cssTexts,
		urls,
		styleSheets,
		selectorFilter,
	};
}

function toImportRecord(value: unknown): Record<string, unknown> | null {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

function normalizeStrings(value: unknown, splitCommas = false): string[] {
	const raw = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
	const out: string[] = [];
	for (const item of raw) {
		if (typeof item !== 'string') continue;
		const candidates = splitCommas ? item.split(',') : [item];
		for (const candidate of candidates) {
			const normalized = candidate.trim();
			if (normalized) out.push(normalized);
		}
	}
	return uniqueStrings(out);
}

function uniqueStrings(values: readonly string[]): string[] {
	return [...new Set(values)];
}

function isSelectorFilter(value: unknown): value is NonNullable<StyleImportCssConfig['selectorFilter']> {
	return typeof value === 'string' || value instanceof RegExp || typeof value === 'function';
}

function selectorPassesFilter(selector: string, filter: StyleImportCssConfig['selectorFilter']): boolean {
	if (!filter) return true;
	if (typeof filter === 'function') {
		try {
			return filter(selector);
		} catch {
			return false;
		}
	}
	if (filter instanceof RegExp) {
		filter.lastIndex = 0;
		return filter.test(selector);
	}
	return selector.includes(filter);
}

function collectStyleRuleSelectors(cssText: string): string[] {
	const withoutComments = cssText.replace(/\/\*[\s\S]*?\*\//gu, '');
	const selectors: string[] = [];
	const rule = /([^{}]+)\{[^{}]*\}/gu;
	for (const match of withoutComments.matchAll(rule)) {
		const prelude = match[1]?.trim() ?? '';
		if (!prelude || prelude.startsWith('@')) continue;
		for (const selector of prelude.split(',')) {
			const normalized = selector.trim();
			if (normalized) selectors.push(normalized);
		}
	}
	return selectors;
}

function parseImportableSelector(selector: string): { element: string; classes: string[] } | null {
	const match = SIMPLE_CLASS_SELECTOR.exec(selector);
	if (!match) return null;
	const element = (match[1] ?? 'p').toLowerCase();
	if (!IMPORTABLE_ELEMENTS.has(element)) return null;
	const classes = normalizeClassList(
		[...(match[2] ?? '').matchAll(/\.([A-Za-z_][A-Za-z0-9_-]*)/gu)].map(item => item[1]),
	);
	return classes.length > 0 ? { element, classes } : null;
}

function uniqueDefinitionName(base: string, element: string, names: Set<string>): string {
	const normalizedBase = normalizeDefinitionName(base) || 'imported-style';
	if (!names.has(normalizedBase)) return normalizedBase;
	const withElement = normalizeDefinitionName(`${element}-${normalizedBase}`);
	if (withElement && !names.has(withElement)) return withElement;
	for (let suffix = 2; suffix < 10000; suffix++) {
		const candidate = normalizeDefinitionName(`${normalizedBase}-${suffix}`);
		if (candidate && !names.has(candidate)) return candidate;
	}
	return `imported-${names.size}`;
}

function normalizeDefinitionName(value: string): string {
	return value
		.replace(/[^A-Za-z0-9_-]+/gu, '-')
		.replace(/^-+/u, '')
		.slice(0, STYLE_NAME_MAX_LENGTH);
}

function classesToLabel(classes: readonly string[]): string {
	return classes
		.join(' ')
		.replace(/[-_]+/gu, ' ')
		.replace(/\b\w/gu, value => value.toUpperCase());
}

function definitionSignature(element: string, classes: readonly string[]): string {
	return `${element}:${[...classes].sort().join('.')}`;
}

function isStyleSheetLike(value: unknown): value is CSSStyleSheet {
	return !!value && typeof value === 'object' && 'cssRules' in value;
}

function readStyleSheetText(sheet: CSSStyleSheet): string | null {
	try {
		return [...sheet.cssRules].map(rule => rule.cssText).join('\n');
	} catch {
		return null;
	}
}

async function fetchStyleSheet(url: string): Promise<string | null> {
	if (!isSafeStyleSheetUrl(url) || typeof fetch !== 'function') return null;
	const controller = typeof AbortController === 'function' ? new AbortController() : null;
	const timeout = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
	try {
		const response = await fetch(url, {
			credentials: 'same-origin',
			signal: controller?.signal,
		});
		if (!response.ok) return null;
		return await response.text();
	} catch {
		return null;
	} finally {
		if (timeout !== null) clearTimeout(timeout);
	}
}

function isSafeStyleSheetUrl(raw: string): boolean {
	try {
		const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/';
		const url = new URL(raw, base);
		return url.protocol === 'http:' || url.protocol === 'https:';
	} catch {
		return false;
	}
}
