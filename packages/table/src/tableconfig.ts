// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';
import {
	TABLE_ALIGNMENT,
	TABLE_ATTRIBUTES_ATTRIBUTE,
	TABLE_BACKGROUND,
	TABLE_BORDER,
	TABLE_HEIGHT,
	TABLE_WIDTH,
} from './constants.js';
import { normalizeBorder, normalizeColor, normalizeCssLength } from './styleutils.js';

export interface TableDefaultPropertiesConfig {
	readonly alignment?: 'left' | 'center' | 'right' | 'default' | null;
	readonly width?: string | number | null;
	readonly height?: string | number | null;
	readonly border?: string | null;
	readonly borderStyle?: string | null;
	readonly borderColor?: string | null;
	readonly borderWidth?: string | number | null;
	readonly background?: string | null;
	readonly backgroundColor?: string | null;
}

export interface TablePropertiesConfig {
	readonly defaultProperties?: TableDefaultPropertiesConfig;
}

export interface TableColumnResizeConfig {
	/** Enables or disables column resizing globally. */
	readonly enabled?: boolean;
	/**
	 * CSS selector evaluated against each source `<table>` independently.
	 *
	 * This allows an integrator to exclude a table class without disabling the
	 * resize command for unrelated tables.
	 */
	readonly selector?: string;
}

export interface TableResizeRestrictionsConfig {
	/** Enables width clamping for table and column resize commands. */
	readonly enabled?: boolean;
	/** Absolute ceiling used when resize UI has no live container measurement. */
	readonly maxWidthPx?: number;
	/** Percentage ceiling relative to the editor container. Defaults to 100. */
	readonly maxWidthPercent?: number;
}

export interface TableConfig {
	readonly allowTabToAddRow?: boolean;
	readonly tableProperties?: TablePropertiesConfig;
	readonly columnResize?: TableColumnResizeConfig;
	readonly resizeRestrictions?: TableResizeRestrictionsConfig;
}

export function tableDefaultConfig(): { table: TableConfig } {
	return {
		table: {
			allowTabToAddRow: true,
			tableProperties: {
				defaultProperties: {},
			},
			columnResize: {
				enabled: true,
				selector: 'table',
			},
			resizeRestrictions: {
				enabled: false,
				maxWidthPercent: 100,
			},
		},
	};
}

/** Clamps a normalized table/column width to configured editor bounds. */
export function restrictTableResizeWidth(value: string | null, configValue: unknown): string | null {
	if (!value) return value;
	const config =
		configValue && typeof configValue === 'object' && !Array.isArray(configValue)
			? (configValue as {
					readonly enabled?: unknown;
					readonly maxWidthPx?: unknown;
					readonly maxWidthPercent?: unknown;
				})
			: {};
	if (config.enabled !== true) return value;
	const match = /^(\d+(?:\.\d+)?)(px|%)$/iu.exec(value);
	if (!match) return value;
	const amount = Number(match[1]);
	if (!Number.isFinite(amount)) return value;
	if (match[2] === '%') {
		const maximum = positiveFinite(config.maxWidthPercent) ?? 100;
		return `${Math.min(amount, maximum)}%`;
	}
	const maximum = positiveFinite(config.maxWidthPx);
	return maximum === null ? value : `${Math.min(amount, maximum)}px`;
}

function positiveFinite(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Returns whether the configured column-resize selector accepts this table. */
export function isTableColumnResizeAllowed(table: model.Element, value: unknown): boolean {
	const config =
		value && typeof value === 'object' && !Array.isArray(value)
			? (value as { readonly enabled?: unknown; readonly selector?: unknown })
			: {};
	if (config.enabled === false) return false;
	const selector = typeof config.selector === 'string' ? config.selector.trim() : 'table';
	if (!selector) return false;
	if (selector === 'table' || selector === '*') return true;

	const element = createSelectorTable(table);
	if (!element) return false;
	try {
		return element.matches(selector);
	} catch {
		return false;
	}
}

function createSelectorTable(table: model.Element): HTMLTableElement | null {
	if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
	const element = document.createElement('table');
	const passthrough = table.getAttribute(TABLE_ATTRIBUTES_ATTRIBUTE);
	if (passthrough && typeof passthrough === 'object' && !Array.isArray(passthrough)) {
		for (const [name, value] of Object.entries(passthrough as Record<string, unknown>)) {
			if (!isSafeSelectorAttributeName(name) || typeof value !== 'string') continue;
			element.setAttribute(name, value);
		}
	}
	const directClass = table.getAttribute('class');
	if (typeof directClass === 'string' && directClass.trim()) {
		element.className = mergeClassNames(element.className, directClass);
	}
	return element;
}

function isSafeSelectorAttributeName(name: string): boolean {
	return /^[A-Za-z_:][A-Za-z0-9_.:-]*$/u.test(name) && !/^on/iu.test(name);
}

function mergeClassNames(left: string, right: string): string {
	return [...new Set(`${left} ${right}`.split(/\s+/u).filter(Boolean))].join(' ');
}

export function readDefaultTableAttributes(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const config = value as TableDefaultPropertiesConfig;
	const attrs: Record<string, unknown> = {};
	const width = normalizeCssLength(config.width);
	const height = normalizeCssLength(config.height);
	const alignment = normalizeTableAlignment(config.alignment);
	const border = normalizeDefaultBorder(config);
	const background = normalizeColor(config.backgroundColor ?? config.background);

	if (width) attrs[TABLE_WIDTH] = width;
	if (height) attrs[TABLE_HEIGHT] = height;
	if (alignment) attrs[TABLE_ALIGNMENT] = alignment;
	if (border) attrs[TABLE_BORDER] = border;
	if (background) attrs[TABLE_BACKGROUND] = background;
	return attrs;
}

function normalizeDefaultBorder(config: TableDefaultPropertiesConfig): string | null {
	const direct = normalizeBorder(config.border);
	if (direct) return direct;
	const width = normalizeCssLength(config.borderWidth);
	const style = safeBorderStyle(config.borderStyle);
	const color = normalizeColor(config.borderColor);
	return normalizeBorder([width, style, color].filter(Boolean).join(' '));
}

function normalizeTableAlignment(value: unknown): 'left' | 'center' | 'right' | null {
	return value === 'left' || value === 'center' || value === 'right' ? value : null;
}

function safeBorderStyle(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().toLowerCase();
	return /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/u.test(trimmed)
		? trimmed
		: null;
}
