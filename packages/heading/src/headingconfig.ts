// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { priorities, type PriorityString } from '@editor-clone/utils';

export type HeadingViewDefinition = string | {
	readonly name: string;
	readonly classes?: string | readonly string[];
};

export type HeadingUpcastAlsoDefinition = HeadingViewDefinition | readonly HeadingViewDefinition[];

export interface HeadingOption {
	readonly model: string;
	readonly view: HeadingViewDefinition;
	readonly title: string;
	readonly class?: string;
	readonly upcastAlso?: HeadingUpcastAlsoDefinition;
	readonly converterPriority?: PriorityString;
}

export interface NormalizedHeadingViewDefinition {
	readonly name: string;
	readonly class?: string;
}

export interface NormalizedHeadingOption {
	readonly model: string;
	readonly view: string;
	readonly title: string;
	readonly class?: string;
	readonly upcastAlso?: readonly NormalizedHeadingViewDefinition[];
	readonly converterPriority?: PriorityString;
}

export const PARAGRAPH_MODEL = 'paragraph';

const MODEL_RE = /^(?:paragraph|[A-Za-z][A-Za-z0-9_-]*)$/;
const VIEW_RE = /^(?:p|h[1-6])$/;

export const DEFAULT_HEADING_OPTIONS: readonly HeadingOption[] = Object.freeze([
	{ model: PARAGRAPH_MODEL, view: 'p', title: 'Paragraph' },
	{ model: 'heading2', view: 'h2', title: 'Heading 2' },
	{ model: 'heading3', view: 'h3', title: 'Heading 3' },
	{ model: 'heading4', view: 'h4', title: 'Heading 4' },
]);

export function readHeadingOptions(editor: Editor): NormalizedHeadingOption[] {
	const raw = editor.config.get('heading.options');
	const source = Array.isArray(raw) ? raw : DEFAULT_HEADING_OPTIONS;
	const out: NormalizedHeadingOption[] = [];
	const seenModels = new Set<string>();
	const seenViews = new Set<string>();

	for (const item of source) {
		const option = normalizeHeadingOption(item);
		if (!option) continue;
		if (seenModels.has(option.model)) continue;
		const viewKey = `${option.view}|${option.class ?? ''}`;
		if (option.model !== PARAGRAPH_MODEL && seenViews.has(viewKey)) continue;
		seenModels.add(option.model);
		seenViews.add(viewKey);
		out.push(option);
	}

	if (!out.some(option => option.model === PARAGRAPH_MODEL)) {
		out.unshift({ model: PARAGRAPH_MODEL, view: 'p', title: 'Paragraph' });
	}

	return out;
}

export function headingModelToViewName(modelName: string, options: readonly NormalizedHeadingOption[]): string | null {
	return options.find(option => option.model === modelName)?.view ?? null;
}

export function isHeadingModelName(modelName: string): boolean {
	return /^heading[1-6]$/.test(modelName);
}

function normalizeHeadingOption(raw: unknown): NormalizedHeadingOption | null {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const model = typeof record.model === 'string' ? record.model.trim() : '';
	const view = normalizeHeadingViewName(record.view);
	const className = normalizeHeadingClass(record.class) ?? normalizeHeadingViewClass(record.view);
	if (!MODEL_RE.test(model) || !VIEW_RE.test(view)) return null;
	if (model === PARAGRAPH_MODEL && view !== 'p') return null;
	if (/^heading[1-6]$/.test(model) && model.slice(-1) !== view.slice(-1)) return null;
	const title =
		typeof record.title === 'string' && record.title.trim()
			? record.title.trim()
			: model === PARAGRAPH_MODEL
			? 'Paragraph'
			: `Heading ${model.slice(-1)}`;
	const upcastAlso = normalizeHeadingUpcastAlso(record.upcastAlso);
	const converterPriority = normalizeConverterPriority(record.converterPriority);
	return {
		model,
		view,
		title,
		...(className ? { class: className } : {}),
		...(upcastAlso.length ? { upcastAlso } : {}),
		...(converterPriority ? { converterPriority } : {}),
	};
}

function normalizeConverterPriority(value: unknown): PriorityString | undefined {
	if (typeof value !== 'string') return undefined;
	return isPriorityString(value) ? value : undefined;
}

function isPriorityString(value: string): value is PriorityString {
	return Object.prototype.hasOwnProperty.call(priorities, value);
}

function normalizeHeadingUpcastAlso(value: unknown): NormalizedHeadingViewDefinition[] {
	const source = Array.isArray(value) ? value : value ? [value] : [];
	const out: NormalizedHeadingViewDefinition[] = [];
	for (const item of source) {
		const name = normalizeHeadingViewName(item);
		if (!VIEW_RE.test(name)) continue;
		const className = typeof item === 'object' && item !== null ? normalizeHeadingViewClass(item) : undefined;
		out.push(className ? { name, class: className } : { name });
	}
	return out;
}

function normalizeHeadingViewName(value: unknown): string {
	if (typeof value === 'string') return value.trim().toLowerCase();
	if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
	const name = (value as Record<string, unknown>).name;
	return typeof name === 'string' ? name.trim().toLowerCase() : '';
}

function normalizeHeadingViewClass(value: unknown): string | undefined {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
	const classes = (value as Record<string, unknown>).classes;
	if (Array.isArray(classes)) return normalizeHeadingClass(classes.join(' '));
	return normalizeHeadingClass(classes);
}

function normalizeHeadingClass(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const className = value.trim().replace(/\s+/g, ' ');
	return className ? className : undefined;
}
