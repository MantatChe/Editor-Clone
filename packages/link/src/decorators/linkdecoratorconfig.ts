// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import {
	DEFAULT_LINK_AUTOMATIC_DECORATOR_ID,
	DEFAULT_LINK_MANUAL_DECORATOR_ID,
	LINK_DECORATOR_PREFIX,
} from '../constants.js';

export interface LinkDecoratorDefinition {
	readonly mode: 'automatic' | 'manual';
	readonly label?: string;
	readonly callback?: (href: string) => boolean;
	readonly attributes?: Record<string, string>;
	readonly classes?: string | readonly string[];
	readonly styles?: string | Record<string, string | number | boolean>;
	readonly defaultValue?: boolean;
}

export interface NormalizedLinkAutomaticDecorator {
	readonly id: string;
	readonly mode: 'automatic';
	readonly callback: (href: string) => boolean;
	readonly attributes: Record<string, string>;
}

export interface NormalizedLinkManualDecorator {
	readonly id: string;
	readonly mode: 'manual';
	readonly label: string;
	readonly attributes: Record<string, string>;
	readonly defaultValue: boolean;
	readonly modelAttribute: string;
}

export interface LinkDecoratorSet {
	readonly automatic: readonly NormalizedLinkAutomaticDecorator[];
	readonly manual: readonly NormalizedLinkManualDecorator[];
}

export interface LinkDecoratorRuntimeAttributes {
	readonly view: Record<string, string>;
	readonly manualSelection: Record<string, boolean>;
}

export const DEFAULT_LINK_DECORATORS: Record<string, LinkDecoratorDefinition> = Object.freeze({
	[DEFAULT_LINK_AUTOMATIC_DECORATOR_ID]: Object.freeze({
		mode: 'automatic',
		callback: (href: string) => /^https?:\/\//i.test(href),
		attributes: Object.freeze({ target: '_blank', rel: 'noopener noreferrer' }),
	}),
	[DEFAULT_LINK_MANUAL_DECORATOR_ID]: Object.freeze({
		mode: 'manual',
		label: 'Open in new tab',
		attributes: Object.freeze({ target: '_blank', rel: 'noopener noreferrer' }),
		defaultValue: false,
	}),
});

export function readLinkDecorators(editor: Editor): LinkDecoratorSet {
	const raw = editor.config.get('link.decorators');
	const addTargetToExternalLinks = editor.config.get('link.addTargetToExternalLinks') === true;
	const entries = readDecoratorEntries(raw, addTargetToExternalLinks);
	const automatic: NormalizedLinkAutomaticDecorator[] = [];
	const manual: NormalizedLinkManualDecorator[] = [];

	for (const [id, value] of entries) {
		const normalizedId = normalizeDecoratorId(id);
		if (!normalizedId || !isRecord(value)) continue;
		const mode = value.mode;
		const attrs = normalizeDecoratorAttributes(value);
		if (mode === 'automatic') {
			const callback =
				typeof value.callback === 'function'
					? (value.callback as (href: string) => boolean)
					: DEFAULT_LINK_DECORATORS[DEFAULT_LINK_AUTOMATIC_DECORATOR_ID]!.callback!;
			automatic.push({ id: normalizedId, mode, callback, attributes: attrs });
			continue;
		}
		if (mode === 'manual') {
			manual.push({
				id: normalizedId,
				mode,
				label:
					typeof value.label === 'string' && value.label.trim()
						? value.label.trim()
						: labelFromId(normalizedId),
				attributes: attrs,
				defaultValue: value.defaultValue === true,
				modelAttribute: manualDecoratorAttribute(normalizedId),
			});
		}
	}

	return { automatic, manual };
}

function readDecoratorEntries(raw: unknown, addTargetToExternalLinks: boolean): Array<[string, unknown]> {
	if (Array.isArray(raw)) {
		const entries: Array<[string, unknown]> = [];
		if (addTargetToExternalLinks) {
			entries.push([
				DEFAULT_LINK_AUTOMATIC_DECORATOR_ID,
				DEFAULT_LINK_DECORATORS[DEFAULT_LINK_AUTOMATIC_DECORATOR_ID],
			]);
		}

		const used = new Set(entries.map(([id]) => id));
		for (let index = 0; index < raw.length; index++) {
			const value = raw[index];
			const preferred = isRecord(value) && typeof value.id === 'string'
				? value.id
				: isRecord(value) && typeof value.label === 'string'
					? decoratorIdFromLabel(value.label)
					: `decorator${index + 1}`;
			entries.push([uniqueDecoratorId(preferred, used), value]);
		}
		return entries;
	}

	if (isRecord(raw)) {
		const source = addTargetToExternalLinks
			? { [DEFAULT_LINK_AUTOMATIC_DECORATOR_ID]: DEFAULT_LINK_DECORATORS[DEFAULT_LINK_AUTOMATIC_DECORATOR_ID], ...raw }
			: raw;
		return Object.entries(source);
	}

	return Object.entries(DEFAULT_LINK_DECORATORS);
}

function uniqueDecoratorId(preferred: string, used: Set<string>): string {
	const normalized = normalizeDecoratorId(preferred) ?? 'decorator';
	let candidate = normalized;
	let counter = 2;
	while (used.has(candidate)) {
		candidate = `${normalized}${counter}`;
		counter++;
	}
	used.add(candidate);
	return candidate;
}

function decoratorIdFromLabel(label: string): string {
	const cleaned = label
		.trim()
		.replace(/[^A-Za-z0-9_-]+/g, ' ')
		.split(/\s+/)
		.filter(Boolean);
	if (!cleaned.length) return 'decorator';
	return cleaned
		.map((part, index) => {
			const lower = part.toLowerCase();
			return index === 0 ? lower : lower.replace(/^./, first => first.toUpperCase());
		})
		.join('');
}

export function manualDecoratorAttribute(id: string): string {
	return `${LINK_DECORATOR_PREFIX}${id}`;
}

export function manualDecoratorIdFromAttribute(attribute: string): string | null {
	return attribute.startsWith(LINK_DECORATOR_PREFIX) ? attribute.slice(LINK_DECORATOR_PREFIX.length) : null;
}

export function computeLinkRuntimeAttributes(
	href: string,
	decorators: LinkDecoratorSet,
	modelAttributes: Iterable<[string, unknown]>,
): LinkDecoratorRuntimeAttributes {
	const view: Record<string, string> = {};
	const normalizedHref = href.trim();
	if (normalizedHref) {
		for (const automatic of decorators.automatic) {
			if (safeRunCallback(automatic.callback, normalizedHref)) mergeAttributes(view, automatic.attributes);
		}
	}

	const attrs = new Map(modelAttributes);
	const manualSelection: Record<string, boolean> = {};
	for (const manual of decorators.manual) {
		const enabled = attrs.get(manual.modelAttribute) === true;
		manualSelection[manual.id] = enabled;
		if (enabled) mergeAttributes(view, manual.attributes);
	}
	return { view, manualSelection };
}

export function selectedManualDecoratorsFromAttributes(
	decorators: LinkDecoratorSet,
	modelAttributes: Iterable<[string, unknown]>,
): Record<string, boolean> {
	const attrs = new Map(modelAttributes);
	const selected: Record<string, boolean> = {};
	for (const manual of decorators.manual) {
		selected[manual.id] =
			attrs.get(manual.modelAttribute) === true || (!attrs.has(manual.modelAttribute) && manual.defaultValue);
	}
	return selected;
}

function normalizeDecoratorAttributes(raw: Record<string, unknown>): Record<string, string> {
	const attrs = normalizeAttributes(raw.attributes);
	const classList = normalizeClassList(raw.classes);
	if (classList) attrs.class = attrs.class ? mergeTokenAttribute(attrs.class, classList) : classList;
	const style = normalizeStyleList(raw.styles);
	if (style) attrs.style = attrs.style ? mergeStyleAttribute(attrs.style, style) : style;
	return attrs;
}

function normalizeAttributes(raw: unknown): Record<string, string> {
	if (!isRecord(raw)) return {};
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(raw)) {
		const cleanKey = key.trim().toLowerCase();
		if (!/^[a-z][a-z0-9:-]{0,63}$/i.test(cleanKey)) continue;
		if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue;
		const cleanValue = String(value).trim();
		if (!cleanValue || /[<>"`]/.test(cleanValue)) continue;
		out[cleanKey] = cleanValue;
	}
	return out;
}

function normalizeClassList(raw: unknown): string | null {
	const source = Array.isArray(raw) ? raw.join(' ') : raw;
	if (typeof source !== 'string') return null;
	const tokens = source.split(/\s+/).map(token => token.trim()).filter(Boolean);
	if (!tokens.length) return null;
	if (!tokens.every(token => /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(token))) return null;
	return [...new Set(tokens)].join(' ');
}

function normalizeStyleList(raw: unknown): string | null {
	if (typeof raw === 'string') {
		const declarations = parseStyleAttribute(raw);
		return declarations.size ? serializeStyleAttribute(declarations) : null;
	}
	if (!isRecord(raw)) return null;
	const declarations = new Map<string, string>();
	for (const [key, value] of Object.entries(raw)) {
		const cleanKey = key.trim().toLowerCase();
		if (!/^(?:--)?[a-z][a-z0-9-]{0,63}$/i.test(cleanKey)) continue;
		if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue;
		const cleanValue = String(value).trim();
		if (!cleanValue || cleanValue.length > 160 || /[<>"`]/.test(cleanValue)) continue;
		declarations.set(cleanKey, cleanValue);
	}
	return declarations.size ? serializeStyleAttribute(declarations) : null;
}

function mergeStyleAttribute(left: string, right: string): string {
	return serializeStyleAttribute(new Map([...parseStyleAttribute(left), ...parseStyleAttribute(right)]));
}

function parseStyleAttribute(style: string): Map<string, string> {
	const declarations = new Map<string, string>();
	if (style.length > 500 || /[<>"`]/.test(style)) return declarations;
	for (const part of style.split(';')) {
		const index = part.indexOf(':');
		if (index <= 0) continue;
		const key = part.slice(0, index).trim().toLowerCase();
		const value = part.slice(index + 1).trim();
		if (!/^(?:--)?[a-z][a-z0-9-]{0,63}$/i.test(key)) continue;
		if (!value || value.length > 160 || /[<>"`]/.test(value)) continue;
		declarations.set(key, value);
	}
	return declarations;
}

function serializeStyleAttribute(declarations: Map<string, string>): string {
	return [...declarations.entries()].map(([key, value]) => `${key}: ${value}`).join('; ');
}

function mergeAttributes(target: Record<string, string>, source: Record<string, string>): void {
	for (const [key, value] of Object.entries(source)) {
		if (key === 'rel' && target.rel) {
			target.rel = mergeRel(target.rel, value);
		} else if (key === 'class' && target.class) {
			target.class = mergeTokenAttribute(target.class, value);
		} else {
			target[key] = value;
		}
	}
}

function mergeRel(left: string, right: string): string {
	return mergeTokenAttribute(left, right);
}

function mergeTokenAttribute(left: string, right: string): string {
	const tokens = new Set([...left.split(/\s+/), ...right.split(/\s+/)].filter(Boolean));
	return [...tokens].join(' ');
}

function safeRunCallback(callback: (href: string) => boolean, href: string): boolean {
	try {
		return callback(href) === true;
	} catch {
		return false;
	}
}

function labelFromId(id: string): string {
	return id
		.replace(/[-_]+/g, ' ')
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replace(/^./, first => first.toUpperCase());
}

function normalizeDecoratorId(value: string): string | null {
	const id = value.trim();
	return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) ? id : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
}
