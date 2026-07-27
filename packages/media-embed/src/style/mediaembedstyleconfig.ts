// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_MEDIA_EMBED_STYLE_VALUE } from './constants.js';
import { classesToString, normalizeClassList } from './mediaembedstyleutils.js';

export interface MediaEmbedStyleDefinition {
	readonly name: string;
	readonly className: string;
	readonly title: string;
}

export interface RawMediaEmbedStyleDefinition {
	readonly name?: unknown;
	readonly title?: unknown;
	readonly className?: unknown;
	readonly class?: unknown;
}

export const DEFAULT_MEDIA_EMBED_STYLE_DEFINITIONS: readonly MediaEmbedStyleDefinition[] = Object.freeze([
	Object.freeze({ name: 'block', title: 'Block media', className: 'media-embed-style-block' }),
	Object.freeze({ name: 'side', title: 'Side media', className: 'media-embed-style-side' }),
	Object.freeze({ name: 'alignLeft', title: 'Align left', className: 'media-embed-style-align-left' }),
	Object.freeze({ name: 'alignCenter', title: 'Align center', className: 'media-embed-style-align-center' }),
	Object.freeze({ name: 'alignRight', title: 'Align right', className: 'media-embed-style-align-right' }),
]);

const STYLE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const CLASS_TOKEN_RE = /^[A-Za-z0-9_-][A-Za-z0-9_:-]*$/;

export function readMediaEmbedStyleDefinitions(editor: Editor): MediaEmbedStyleDefinition[] {
	const raw = editor.config.get('mediaEmbed.styles');
	const source = Array.isArray(raw) ? raw : DEFAULT_MEDIA_EMBED_STYLE_DEFINITIONS;
	return normalizeMediaEmbedStyleDefinitions(source);
}

export function normalizeMediaEmbedStyleDefinitions(source: readonly unknown[]): MediaEmbedStyleDefinition[] {
	const definitions: MediaEmbedStyleDefinition[] = [];
	const seenNames = new Set<string>();

	for (const item of source) {
		const definition = normalizeMediaEmbedStyleDefinition(item);
		if (!definition || seenNames.has(definition.name)) continue;
		seenNames.add(definition.name);
		definitions.push(definition);
	}

	return definitions;
}

export function normalizeMediaEmbedStyleValue(
	value: unknown,
	definitions: readonly MediaEmbedStyleDefinition[],
): string {
	if (typeof value !== 'string') return DEFAULT_MEDIA_EMBED_STYLE_VALUE;
	const normalized = value.trim();
	if (!normalized || normalized === DEFAULT_MEDIA_EMBED_STYLE_VALUE) return DEFAULT_MEDIA_EMBED_STYLE_VALUE;
	return definitions.some(definition => definition.name === normalized)
		? normalized
		: DEFAULT_MEDIA_EMBED_STYLE_VALUE;
}

export function getMediaEmbedStyleDefinitionByName(
	definitions: readonly MediaEmbedStyleDefinition[],
	name: string,
): MediaEmbedStyleDefinition | null {
	return definitions.find(definition => definition.name === name) ?? null;
}

export function getManagedMediaEmbedStyleClassNames(definitions: readonly MediaEmbedStyleDefinition[]): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	for (const definition of definitions) {
		const className = definition.className.trim();
		if (!className || seen.has(className)) continue;
		seen.add(className);
		out.push(className);
	}
	return out;
}

export function readMediaEmbedStyleNameFromClass(
	classString: unknown,
	definitions: readonly MediaEmbedStyleDefinition[],
): string | null {
	const classes = new Set(normalizeClassList(classString));
	for (const definition of definitions) {
		if (definition.className && classes.has(definition.className)) return definition.name;
	}
	return null;
}

function normalizeMediaEmbedStyleDefinition(raw: unknown): MediaEmbedStyleDefinition | null {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as RawMediaEmbedStyleDefinition;
	const name = typeof record.name === 'string' ? record.name.trim() : '';
	if (!STYLE_NAME_RE.test(name) || name === DEFAULT_MEDIA_EMBED_STYLE_VALUE) return null;

	const className = normalizeClassName(record.className ?? record.class);
	if (className && !CLASS_TOKEN_RE.test(className)) return null;

	const title =
		typeof record.title === 'string' && record.title.trim() ? record.title.trim() : nameToTitle(name, className);

	return { name, className, title };
}

function normalizeClassName(value: unknown): string {
	if (typeof value !== 'string') return '';
	return value.trim();
}

function nameToTitle(name: string, className: string): string {
	const prettified = name
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replace(/[-_]+/g, ' ')
		.replace(/\b\w/g, match => match.toUpperCase());
	return prettified || classesToString([className]) || name;
}
