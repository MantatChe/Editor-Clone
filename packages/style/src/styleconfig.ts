// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_STYLE_VALUE } from './constants.js';
import { classesToString, normalizeClassList } from './styleutils.js';

export interface StyleDefinition {
	readonly name: string;
	readonly element: string;
	readonly classes: readonly string[];
	readonly label: string;
}

export interface RawStyleDefinition {
	readonly name?: unknown;
	readonly element?: unknown;
	/** TinyMCE migration alias for a simple element selector such as `p` or `img`. */
	readonly selector?: unknown;
	readonly classes?: unknown;
	readonly class?: unknown;
	readonly label?: unknown;
	readonly title?: unknown;
}

export const DEFAULT_STYLE_DEFINITIONS: readonly StyleDefinition[] = Object.freeze([
	Object.freeze({ name: 'lead', element: 'p', classes: Object.freeze(['editor-style-lead']), label: 'Lead paragraph' }),
	Object.freeze({ name: 'callout', element: 'p', classes: Object.freeze(['editor-style-callout']), label: 'Callout' }),
	Object.freeze({
		name: 'heading-accent',
		element: 'h2',
		classes: Object.freeze(['editor-style-heading-accent']),
		label: 'Heading accent',
	}),
]);

const STYLE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const VIEW_ELEMENT_RE = /^[a-z][a-z0-9-]{0,63}$/;

export function readStyleDefinitions(editor: Editor): StyleDefinition[] {
	const raw = editor.config.get('style.definitions');
	const compatibilityFormats = editor.config.get('style_formats');
	const source = Array.isArray(compatibilityFormats)
		? normalizeStyleFormatsCompatibility(compatibilityFormats)
		: Array.isArray(raw)
			? raw
			: DEFAULT_STYLE_DEFINITIONS;
	return normalizeStyleDefinitions(source);
}

export function normalizeStyleDefinitions(source: readonly unknown[]): StyleDefinition[] {
	const definitions: StyleDefinition[] = [];
	const seenNames = new Set<string>();

	for (const item of source) {
		const definition = normalizeStyleDefinition(item);
		if (!definition || seenNames.has(definition.name)) continue;
		seenNames.add(definition.name);
		definitions.push(definition);
	}

	return definitions;
}

export function normalizeStyleValue(value: unknown, definitions: readonly StyleDefinition[]): string {
	if (typeof value !== 'string') return DEFAULT_STYLE_VALUE;
	const normalized = value.trim();
	if (!normalized || normalized === DEFAULT_STYLE_VALUE) return DEFAULT_STYLE_VALUE;
	return definitions.some(definition => definition.name === normalized) ? normalized : DEFAULT_STYLE_VALUE;
}

export function getDefinitionByName(definitions: readonly StyleDefinition[], name: string): StyleDefinition | null {
	return definitions.find(definition => definition.name === name) ?? null;
}

export function getManagedClasses(definitions: readonly StyleDefinition[], elementName?: string): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	for (const definition of definitions) {
		if (elementName && definition.element !== elementName) continue;
		for (const cls of definition.classes) {
			if (seen.has(cls)) continue;
			seen.add(cls);
			out.push(cls);
		}
	}
	return out;
}

export function getMatchingDefinitionsForElement(
	definitions: readonly StyleDefinition[],
	elementName: string,
	classString: unknown,
): StyleDefinition[] {
	const classes = new Set(normalizeClassList(classString));
	return definitions.filter(
		definition => definition.element === elementName && definition.classes.every(cls => classes.has(cls)),
	);
}

function normalizeStyleDefinition(raw: unknown): StyleDefinition | null {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as RawStyleDefinition;
	const name = typeof record.name === 'string' ? record.name.trim() : '';
	if (!STYLE_NAME_RE.test(name) || name === DEFAULT_STYLE_VALUE) return null;

	const element = typeof record.element === 'string' ? record.element.trim().toLowerCase() : '';
	if (!VIEW_ELEMENT_RE.test(element)) return null;

	const classes = normalizeClassList(record.classes ?? record.class);
	if (classes.length === 0) return null;

	const label =
		typeof record.label === 'string' && record.label.trim()
			? record.label.trim()
			: typeof record.title === 'string' && record.title.trim()
				? record.title.trim()
				: nameToLabel(name, classes);

	return { name, element, classes, label };
}

function normalizeStyleFormatsCompatibility(source: readonly unknown[]): readonly unknown[] {
	return source.map((item, index) => {
		if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
		const record = item as RawStyleDefinition;
		const selector = normalizeSimpleElementSelector(record.selector);
		const title = typeof record.title === 'string' ? record.title.trim() : '';
		const name =
			typeof record.name === 'string' && STYLE_NAME_RE.test(record.name.trim())
				? record.name.trim()
				: compatibilityStyleName(title, index);
		return {
			...record,
			name,
			element: record.element ?? selector,
			label: record.label ?? title,
		};
	});
}

function normalizeSimpleElementSelector(value: unknown): string {
	if (typeof value !== 'string') return '';
	const selector = value.trim().toLowerCase();
	return VIEW_ELEMENT_RE.test(selector) ? selector : '';
}

function compatibilityStyleName(title: string, index: number): string {
	const slug = title
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 64);
	return STYLE_NAME_RE.test(slug) ? slug : `style-format-${index + 1}`;
}

function nameToLabel(name: string, classes: readonly string[]): string {
	const prettified = name.replace(/[-_]+/g, ' ').replace(/\b\w/g, match => match.toUpperCase());
	return prettified || classesToString(classes);
}
