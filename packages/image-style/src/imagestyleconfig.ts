// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { IMAGE_BLOCK, IMAGE_INLINE, type ImageModelName } from '@editor-clone/image';
import { DEFAULT_IMAGE_STYLE_VALUE } from './constants.js';
import { classesToString, normalizeClassList } from './imagestyleutils.js';

export interface ImageStyleDefinition {
	readonly name: string;
	readonly className: string;
	readonly title: string;
	readonly group?: string;
	readonly modelElements: readonly ImageModelName[];
}

export interface RawImageStyleDefinition {
	readonly name?: unknown;
	readonly title?: unknown;
	readonly className?: unknown;
	readonly class?: unknown;
	readonly group?: unknown;
	readonly modelElements?: unknown;
}

export const DEFAULT_IMAGE_STYLE_DEFINITIONS: readonly ImageStyleDefinition[] = Object.freeze([
	Object.freeze({ name: 'full', title: 'Full width', className: 'image-style-full', modelElements: [IMAGE_BLOCK] as const }),
	Object.freeze({ name: 'side', title: 'Side image', className: 'image-style-side', modelElements: [IMAGE_BLOCK] as const }),
	Object.freeze({
		name: 'alignLeft',
		title: 'Align left',
		className: 'image-style-align-left',
		modelElements: [IMAGE_BLOCK] as const,
	}),
	Object.freeze({
		name: 'alignCenter',
		title: 'Align center',
		className: 'image-style-align-center',
		modelElements: [IMAGE_BLOCK] as const,
	}),
	Object.freeze({
		name: 'alignRight',
		title: 'Align right',
		className: 'image-style-align-right',
		modelElements: [IMAGE_BLOCK] as const,
	}),
]);

const STYLE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const STYLE_GROUP_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const CLASS_TOKEN_RE = /^[A-Za-z0-9_-][A-Za-z0-9_:-]*$/;

export function readImageStyleDefinitions(editor: Editor): ImageStyleDefinition[] {
	const raw = editor.config.get('image.styles');
	const source = Array.isArray(raw) ? raw : DEFAULT_IMAGE_STYLE_DEFINITIONS;
	return normalizeImageStyleDefinitions(source);
}

export function normalizeImageStyleDefinitions(source: readonly unknown[]): ImageStyleDefinition[] {
	const definitions: ImageStyleDefinition[] = [];
	const seenNames = new Set<string>();

	for (const item of source) {
		const definition = normalizeImageStyleDefinition(item);
		if (!definition || seenNames.has(definition.name)) continue;
		seenNames.add(definition.name);
		definitions.push(definition);
	}

	return definitions;
}

export function normalizeImageStyleValue(value: unknown, definitions: readonly ImageStyleDefinition[]): string {
	return readImageStyleNames(value, definitions).join(' ') || DEFAULT_IMAGE_STYLE_VALUE;
}

export function getDefinitionByName(
	definitions: readonly ImageStyleDefinition[],
	name: string,
): ImageStyleDefinition | null {
	return definitions.find(definition => definition.name === name) ?? null;
}

export function getManagedStyleClassNames(definitions: readonly ImageStyleDefinition[]): string[] {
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

export function readImageStyleNames(value: unknown, definitions: readonly ImageStyleDefinition[]): string[] {
	if (typeof value !== 'string') return [];
	const byName = new Map(definitions.map(definition => [definition.name, definition] as const));
	const out: string[] = [];
	const seen = new Set<string>();
	for (const raw of value.split(/\s+/)) {
		const name = raw.trim();
		if (!name || seen.has(name) || !byName.has(name)) continue;
		seen.add(name);
		out.push(name);
	}
	return out;
}

export function readImageStyleNamesFromFigureClass(
	classString: unknown,
	definitions: readonly ImageStyleDefinition[],
): string {
	return readImageStyleNamesFromClass(classString, definitions, IMAGE_BLOCK);
}

export function readImageStyleNamesFromClass(
	classString: unknown,
	definitions: readonly ImageStyleDefinition[],
	modelName: ImageModelName,
): string {
	const classes = new Set(normalizeClassList(classString));
	const names: string[] = [];
	for (const definition of definitions) {
		if (!definition.modelElements.includes(modelName)) continue;
		if (definition.className && classes.has(definition.className)) names.push(definition.name);
	}
	return names.join(' ');
}

export function readImageStyleNameFromFigureClass(
	classString: unknown,
	definitions: readonly ImageStyleDefinition[],
): string | null {
	return readImageStyleNamesFromFigureClass(classString, definitions).split(/\s+/).filter(Boolean)[0] ?? null;
}

export function getImageStyleGroup(definition: ImageStyleDefinition): string {
	return definition.group ?? inferImageStyleGroup(definition.name, definition.className);
}

function normalizeImageStyleDefinition(raw: unknown): ImageStyleDefinition | null {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as RawImageStyleDefinition;
	const name = typeof record.name === 'string' ? record.name.trim() : '';
	if (!STYLE_NAME_RE.test(name) || name === DEFAULT_IMAGE_STYLE_VALUE) return null;

	const className = normalizeClassName(record.className ?? record.class);
	if (className && !CLASS_TOKEN_RE.test(className)) return null;

	const title =
		typeof record.title === 'string' && record.title.trim() ? record.title.trim() : nameToTitle(name, className);

	const group =
		typeof record.group === 'string' && STYLE_GROUP_RE.test(record.group.trim())
			? record.group.trim()
			: inferImageStyleGroup(name, className);

	return { name, className, title, group, modelElements: normalizeModelElements(record.modelElements) };
}

function normalizeModelElements(value: unknown): readonly ImageModelName[] {
	if (!Array.isArray(value)) return [IMAGE_BLOCK];
	const out: ImageModelName[] = [];
	for (const raw of value) {
		if (raw === IMAGE_BLOCK || raw === IMAGE_INLINE) out.push(raw);
	}
	return out.length > 0 ? [...new Set(out)] : [IMAGE_BLOCK];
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

function inferImageStyleGroup(name: string, className: string): string {
	if (/^(?:full|side|inline|alignLeft|alignCenter|alignRight)$/u.test(name)) return 'layout';
	const normalized = `${name} ${className}`.toLowerCase();
	if (/\balign(?:left|right|center|blockleft|blockright)?\b|(?:^|[-_])align[-_]/.test(normalized)) return 'layout';
	if (/\b(?:full|side|half|size|inline|block)(?:size)?\b|(?:^|[-_])(?:full|side|half|size|inline|block)(?:[-_]|$)/.test(normalized)) {
		return 'size';
	}
	return `custom:${name}`;
}
