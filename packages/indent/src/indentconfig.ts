// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import {
	DEFAULT_INDENT_MAX,
	DEFAULT_INDENT_MINIMUM_CONTENT_WIDTH,
	DEFAULT_INDENT_OFFSET,
	DEFAULT_INDENT_UNIT,
} from './constants.js';

export interface IndentConfig {
	readonly offset: number;
	readonly unit: string;
	readonly max: number;
	readonly constrainToEditable: boolean;
	readonly minimumContentWidth: number;
	readonly indentOnTab: boolean;
	readonly tabSpaces: number;
	readonly tabCharacter: 'space' | 'nbsp';
}

const UNIT_RE = /^(?:px|em|rem)$/;

export function readIndentConfig(editor: Editor): IndentConfig {
	const offset = positiveNumber(editor.config.get('indent.offset'), DEFAULT_INDENT_OFFSET);
	const unit = normalizeUnit(editor.config.get('indent.unit'));
	const max = positiveInteger(editor.config.get('indent.max'), DEFAULT_INDENT_MAX);
	const constrainToEditable = editor.config.get('indent.constrainToEditable') !== false;
	const minimumContentWidth = positiveNumber(
		editor.config.get('indent.minimumContentWidth'),
		DEFAULT_INDENT_MINIMUM_CONTENT_WIDTH,
	);
	const indentOnTab = editor.config.get('indent.indentOnTab') === true;
	const tabSpaces = positiveInteger(editor.config.get('indent.tabSpaces'), 4);
	const tabCharacter = editor.config.get('indent.tabCharacter') === 'nbsp' ? 'nbsp' : 'space';
	return {
		offset,
		unit,
		max,
		constrainToEditable,
		minimumContentWidth,
		indentOnTab,
		tabSpaces,
		tabCharacter,
	};
}

/** Returns the configured safety cap constrained by the current editable width. */
export function effectiveIndentMax(editor: Editor, config: IndentConfig): number {
	if (!config.constrainToEditable) return config.max;
	const editable = getIndentEditableElement(editor);
	if (!editable) return config.max;
	const width = editable.clientWidth || editable.getBoundingClientRect().width;
	if (!Number.isFinite(width) || width <= 0) return config.max;
	const offset = indentOffsetInPixels(config, editable);
	if (!Number.isFinite(offset) || offset <= 0) return config.max;
	const widthLimit = Math.max(0, Math.floor((width - config.minimumContentWidth) / offset));
	return Math.min(config.max, widthLimit);
}

export function getIndentEditableElement(editor: Editor): HTMLElement | null {
	const ui = (
		editor as Editor & {
			readonly ui?: {
				getEditableElement?: () => HTMLElement | null;
				readonly view?: {
					readonly editableView?: { readonly element?: HTMLElement | null };
					readonly editable?: { readonly element?: HTMLElement | null };
				};
			};
		}
	).ui;
	return ui?.getEditableElement?.() ?? ui?.view?.editableView?.element ?? ui?.view?.editable?.element ?? null;
}

function indentOffsetInPixels(config: IndentConfig, editable: HTMLElement): number {
	if (config.unit === 'px') return config.offset;
	if (typeof getComputedStyle !== 'function') return Number.NaN;
	if (config.unit === 'em') {
		return config.offset * positiveCssPixels(getComputedStyle(editable).fontSize);
	}
	const root = editable.ownerDocument.documentElement;
	return config.offset * positiveCssPixels(getComputedStyle(root).fontSize);
}

function positiveCssPixels(value: string): number {
	const parsed = Number.parseFloat(value);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : Number.NaN;
}

export function normalizeIndentLevel(value: unknown, config: IndentConfig): number {
	if (typeof value === 'number' && Number.isFinite(value)) return clampLevel(Math.round(value), config.max);
	if (typeof value === 'string' && value.trim()) return clampLevel(Number.parseInt(value.trim(), 10), config.max);
	return 0;
}

export function indentCssValue(level: number, config: IndentConfig): string {
	return `${normalizeIndentLevel(level, config) * config.offset}${config.unit}`;
}

export function indentLevelFromCssValue(value: unknown, config: IndentConfig): number {
	if (typeof value !== 'string') return 0;
	const match = /^(-?\d+(?:\.\d+)?)([a-z%]*)$/i.exec(value.trim());
	if (!match) return 0;
	const amount = Number.parseFloat(match[1]!);
	const unit = match[2] || 'px';
	if (!Number.isFinite(amount) || amount <= 0) return 0;
	if (unit.toLowerCase() !== config.unit.toLowerCase()) return 0;
	return clampLevel(Math.round(amount / config.offset), config.max);
}

function positiveNumber(value: unknown, fallback: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return fallback;
	return value;
}

function positiveInteger(value: unknown, fallback: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return fallback;
	return Math.max(1, Math.floor(value));
}

function normalizeUnit(value: unknown): string {
	if (typeof value !== 'string') return DEFAULT_INDENT_UNIT;
	const unit = value.trim().toLowerCase();
	return UNIT_RE.test(unit) ? unit : DEFAULT_INDENT_UNIT;
}

function clampLevel(value: number, max: number): number {
	if (!Number.isFinite(value)) return 0;
	return Math.max(0, Math.min(max, Math.round(value)));
}
