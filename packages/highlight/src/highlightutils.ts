// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { applyAttributesToChildren, normalizeCssColor, parseStyleDeclaration } from '@editor-clone/color';

export const HIGHLIGHT = 'highlight';

type UpcastResult = conversion.UpcastResult;

export type HighlightKind = 'marker' | 'pen';

export interface HighlightOptionDefinition {
	readonly title: string;
	readonly model: string;
	readonly className: string;
	readonly color: string;
	readonly type: HighlightKind;
}

export const DEFAULT_HIGHLIGHT_OPTIONS: HighlightOptionDefinition[] = [
	{
		title: 'Yellow marker',
		model: 'yellowMarker',
		className: 'ck-highlight-marker-yellow',
		color: '#fff59d',
		type: 'marker',
	},
	{
		title: 'Green marker',
		model: 'greenMarker',
		className: 'ck-highlight-marker-green',
		color: '#c8e6c9',
		type: 'marker',
	},
	{
		title: 'Pink marker',
		model: 'pinkMarker',
		className: 'ck-highlight-marker-pink',
		color: '#f8bbd0',
		type: 'marker',
	},
	{
		title: 'Red pen',
		model: 'redPen',
		className: 'ck-highlight-pen-red',
		color: '#d50000',
		type: 'pen',
	},
	{
		title: 'Green pen',
		model: 'greenPen',
		className: 'ck-highlight-pen-green',
		color: '#1b5e20',
		type: 'pen',
	},
];

export function readHighlightOptions(editor: Editor): HighlightOptionDefinition[] {
	const raw = editor.config.get('highlight.options');
	if (!Array.isArray(raw)) return DEFAULT_HIGHLIGHT_OPTIONS;
	const out: HighlightOptionDefinition[] = [];
	for (const item of raw) {
		if (typeof item === 'string') {
			const fallback = DEFAULT_HIGHLIGHT_OPTIONS.find(option => option.model === item);
			if (fallback) out.push(fallback);
			continue;
		}
		if (!item || typeof item !== 'object') continue;
		const record = item as Record<string, unknown>;
		const modelValue = typeof record.model === 'string' ? record.model.trim() : '';
		const color = normalizeCssColor(record.color);
		const type = record.type === 'pen' ? 'pen' : 'marker';
		const className = readHighlightClassName(record);
		if (!isSafeModelValue(modelValue) || !color || !isSafeClassList(className)) continue;
		out.push({
			title: typeof record.title === 'string' ? record.title : modelValue,
			model: modelValue,
			className,
			color,
			type,
		});
	}
	return out.length > 0 ? out : DEFAULT_HIGHLIGHT_OPTIONS;
}

export function normalizeHighlightValue(value: unknown, definitions = DEFAULT_HIGHLIGHT_OPTIONS): string | null {
	if (typeof value !== 'string') return null;
	const next = value.trim();
	return definitions.some(def => def.model === next) ? next : null;
}

export function findHighlightDefinition(
	value: unknown,
	definitions = DEFAULT_HIGHLIGHT_OPTIONS,
): HighlightOptionDefinition | null {
	const modelValue = normalizeHighlightValue(value, definitions);
	if (!modelValue) return null;
	return definitions.find(def => def.model === modelValue) ?? null;
}

export function applyHighlightToChildren(children: UpcastResult[], value: string): UpcastResult[] {
	return applyAttributesToChildren(children, { [HIGHLIGHT]: value });
}

export function classList(value: string | undefined): string[] {
	return (value ?? '')
		.split(/\s+/)
		.map(part => part.trim())
		.filter(Boolean);
}

export function findHighlightByClass(
	classAttribute: string | undefined,
	definitions = DEFAULT_HIGHLIGHT_OPTIONS,
): HighlightOptionDefinition | null {
	const classes = new Set(classList(classAttribute));
	return definitions.find(def => classList(def.className).every(token => classes.has(token))) ?? null;
}

export function firstMarkerHighlightDefinition(
	definitions = DEFAULT_HIGHLIGHT_OPTIONS,
): HighlightOptionDefinition | null {
	return definitions.find(def => def.type === 'marker') ?? null;
}

export function findHighlightByStyle(
	style: string | undefined,
	definitions = DEFAULT_HIGHLIGHT_OPTIONS,
	kind?: HighlightKind,
): HighlightOptionDefinition | null {
	if (!style) return null;
	const declarations = parseStyleDeclaration(style);
	const background = normalizeCssColor(declarations.get('background-color') ?? declarations.get('background'));
	const color = normalizeCssColor(declarations.get('color'));
	return (
		definitions.find(def => {
			if (kind && def.type !== kind) return false;
			return def.type === 'marker' ? background === def.color : color === def.color;
		}) ?? null
	);
}

export function highlightElementName(definition: HighlightOptionDefinition): 'mark' | 'span' {
	return definition.type === 'marker' ? 'mark' : 'span';
}

export function highlightStyle(definition: HighlightOptionDefinition): string {
	const prop = definition.type === 'marker' ? 'background-color' : 'color';
	return `${prop}: ${definition.color}`;
}

export function findHighlightAncestor(node: view.ViewNode): view.AttributeElement | null {
	let parent = node.parent;
	while (parent) {
		if (parent instanceof view.AttributeElement && findHighlightByClass(parent.getAttribute('class'))) {
			return parent;
		}
		parent = 'parent' in parent ? parent.parent : null;
	}
	return null;
}

export function wrapHighlightAttribute(
	viewText: view.ViewText,
	writer: view.DowncastWriter,
	definition: HighlightOptionDefinition,
	priority: number,
): void {
	unwrapHighlightAttribute(viewText, writer);
	const target = findStyleWrapTarget(viewText);
	const range = writer.createRange(writer.createPositionBefore(target), writer.createPositionAfter(target));
	writer.wrap(
		range,
		writer.createAttributeElement(highlightElementName(definition), priority, {
			class: definition.className,
			style: highlightStyle(definition),
		}),
	);
}

function findStyleWrapTarget(viewText: view.ViewText): view.ViewNode {
	let target: view.ViewNode = viewText;
	let parent = viewText.parent;

	while (parent instanceof view.AttributeElement && parent.parent && !isBaselineShiftContainer(parent)) {
		target = parent;
		parent = parent.parent;
	}

	return target;
}

function isBaselineShiftContainer(element: view.AttributeElement): boolean {
	return element.name === 'sup' || element.name === 'sub';
}

export function unwrapHighlightAttribute(viewText: view.ViewText, writer: view.DowncastWriter): void {
	const wrapper = findHighlightAncestor(viewText);
	if (!wrapper) return;
	const range = writer.createRange(
		writer.createPositionAt(wrapper, 0),
		writer.createPositionAt(wrapper, wrapper.maxOffset),
	);
	writer.unwrap(range, wrapper);
}

function isSafeModelValue(value: string): boolean {
	return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value);
}

function readHighlightClassName(record: Record<string, unknown>): string {
	if (typeof record.className === 'string') return normalizeClassListString(record.className);
	// Reference Editor's early public highlight examples used `class` in user configs.
	// Keep that alias so persisted `<mark class="marker yellow">…</mark>`
	// content can be upcast and saved again instead of being stripped.
	if (typeof record.class === 'string') return normalizeClassListString(record.class);
	return '';
}

function normalizeClassListString(value: string): string {
	return classList(value).join(' ');
}

function isSafeClassList(value: string): boolean {
	const classes = classList(value);
	return classes.length > 0 && classes.length <= 8 && classes.every(isSafeCssClassToken);
}

function isSafeCssClassToken(value: string): boolean {
	return /^[A-Za-z][A-Za-z0-9_-]{0,95}$/.test(value);
}

export function modelToDropdownOptions(
	definitions: readonly HighlightOptionDefinition[],
): Array<{ title: string; model: string | null }> {
	return [
		{ title: 'No highlight', model: null },
		...definitions.map(def => ({ title: def.title, model: def.model })),
	];
}

export function highlightRangeContainsText(selection: model.Selection): boolean {
	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type === 'text') return true;
		}
	}
	return false;
}
