// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_ALIGNMENT } from './constants.js';

export type AlignmentValue = 'left' | 'right' | 'center' | 'justify';
export type AlignmentOutputMode = 'style' | 'class';

export interface AlignmentOption {
	readonly value: AlignmentValue;
	readonly label: string;
}

export type AlignmentAllowedBlockNameSet = ReadonlySet<string>;

export const DEFAULT_ALIGNMENT_OPTIONS: readonly AlignmentOption[] = Object.freeze([
	{ value: 'left', label: 'Left' },
	{ value: 'center', label: 'Center' },
	{ value: 'right', label: 'Right' },
	{ value: 'justify', label: 'Justify' },
]);

const ALIGNMENT_VALUES = new Set<AlignmentValue>(['left', 'right', 'center', 'justify']);

export function normalizeAlignmentValue(value: unknown): AlignmentValue | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim().toLowerCase();
	return ALIGNMENT_VALUES.has(normalized as AlignmentValue) ? (normalized as AlignmentValue) : null;
}

export function normalizeAlignmentValueWithDefault(value: unknown): AlignmentValue {
	return normalizeAlignmentValue(value) ?? (DEFAULT_ALIGNMENT as AlignmentValue);
}

export function readAlignmentOptions(editor: Editor): AlignmentOption[] {
	const raw = editor.config.get('alignment.options');
	const source = Array.isArray(raw) ? raw : DEFAULT_ALIGNMENT_OPTIONS;
	const out: AlignmentOption[] = [];
	const seen = new Set<AlignmentValue>();

	for (const item of source) {
		const option = normalizeAlignmentOption(item);
		if (!option || seen.has(option.value)) continue;
		seen.add(option.value);
		out.push(option);
	}

	for (const option of DEFAULT_ALIGNMENT_OPTIONS) {
		if (!seen.has(option.value)) out.push(option);
	}

	return out;
}

export function readAlignmentOutputMode(editor: Editor): AlignmentOutputMode {
	return editor.config.get('alignment.output') === 'class' ? 'class' : 'style';
}

export function readAlignmentAllowedBlockNames(editor: Editor): AlignmentAllowedBlockNameSet | null {
	const raw = editor.config.get('alignment.allowedBlocks');
	if (!Array.isArray(raw)) return null;
	const names = raw.map(normalizeBlockName).filter((name): name is string => Boolean(name));
	return new Set(names);
}

function normalizeAlignmentOption(raw: unknown): AlignmentOption | null {
	if (typeof raw === 'string') {
		const value = normalizeAlignmentValue(raw);
		return value ? { value, label: labelForAlignment(value) } : null;
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const value = normalizeAlignmentValue(record.value);
	if (!value) return null;
	const label =
		typeof record.label === 'string' && record.label.trim()
			? record.label.trim()
			: typeof record.title === 'string' && record.title.trim()
				? record.title.trim()
				: labelForAlignment(value);
	return { value, label };
}

function labelForAlignment(value: AlignmentValue): string {
	return value[0]!.toUpperCase() + value.slice(1);
}

function normalizeBlockName(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const name = value.trim();
	if (!name) return null;
	const lower = name.toLowerCase();
	if (lower === 'p' || lower === 'paragraph') return 'paragraph';
	if (/^h[1-6]$/.test(lower)) return `heading${lower.slice(1)}`;
	if (/^heading[1-6]$/.test(lower)) return lower;
	if (lower === 'pre') return 'codeBlock';
	if (lower === 'blockquote' || lower === 'block-quote') return 'blockQuote';
	return name;
}
