// SPDX-License-Identifier: MIT

import { IMAGE_WIDTH } from './constants.js';

const SIZE_VALUE_RE = /^(\d+(?:\.\d+)?)(px|%)$/i;
const UNIT_LESS_PIXEL_VALUE_RE = /^(\d+(?:\.\d+)?)$/;

export function parseStyle(style: string | undefined): Map<string, string> {
	const out = new Map<string, string>();
	if (!style) return out;
	for (const declaration of style.split(';')) {
		const trimmed = declaration.trim();
		if (!trimmed) continue;
		const sep = trimmed.indexOf(':');
		if (sep === -1) continue;
		const key = trimmed.slice(0, sep).trim().toLowerCase();
		const value = trimmed.slice(sep + 1).trim();
		if (key && value) out.set(key, value);
	}
	return out;
}

export function mergeStyle(style: string | undefined, updates: Record<string, string | null | undefined>): string {
	const declarations = parseStyle(style);
	for (const [rawKey, value] of Object.entries(updates)) {
		const key = rawKey.toLowerCase();
		if (value === null || value === undefined || value === '') declarations.delete(key);
		else declarations.set(key, value);
	}
	return [...declarations.entries()].map(([key, value]) => `${key}:${value}`).join(';');
}

/** Reads a canonical image width string from a view `<img>` element, if present. */
export function readImageWidthFromViewElement(element: { getAttribute(name: string): unknown }): string | null {
	const preservedStyleWidth = element.getAttribute('data-editor-clone-style-width');
	if (typeof preservedStyleWidth === 'string') {
		const normalized = normalizeImageWidth(preservedStyleWidth.trim());
		if (normalized) return normalized;
	}
	const style = element.getAttribute('style');
	if (typeof style === 'string') {
		const match = style.match(/(?:^|;)\s*width\s*:\s*([^;]+)/i);
		if (match?.[1]) {
			const normalized = normalizeImageWidth(match[1].trim());
			if (normalized) return normalized;
		}
	}
	const widthAttr = element.getAttribute('width');
	if (typeof widthAttr === 'string') {
		const normalized = normalizeImageWidth(widthAttr.trim());
		if (normalized) return normalized;
	}
	return null;
}

/** Reads a canonical image height string from a view `<img>` element, if present. */
export function readImageHeightFromViewElement(element: { getAttribute(name: string): unknown }): string | null {
	const preservedStyleHeight = element.getAttribute('data-editor-clone-style-height');
	if (typeof preservedStyleHeight === 'string') {
		const normalized = normalizeImageHeight(preservedStyleHeight.trim());
		if (normalized) return normalized;
	}
	const style = element.getAttribute('style');
	if (typeof style === 'string') {
		const match = style.match(/(?:^|;)\s*height\s*:\s*([^;]+)/i);
		if (match?.[1]) {
			const normalized = normalizeImageHeight(match[1].trim());
			if (normalized) return normalized;
		}
	}
	const heightAttr = element.getAttribute('height');
	if (typeof heightAttr === 'string') {
		const normalized = normalizeImageHeight(heightAttr.trim());
		if (normalized) return normalized;
	}
	return null;
}

export function normalizeImageWidth(value: unknown): string | null {
	return normalizeImageSize(value);
}

export function normalizeImageHeight(value: unknown): string | null {
	return normalizeImageSize(value);
}

function normalizeImageSize(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	if (typeof value !== 'string' && typeof value !== 'number') return null;
	const token = String(value).trim();
	const match = SIZE_VALUE_RE.exec(token);
	if (match) return `${match[1]}${match[2]!.toLowerCase()}`;
	const unitLess = UNIT_LESS_PIXEL_VALUE_RE.exec(token);
	if (unitLess) return `${unitLess[1]}px`;
	return null;
}

export function parseWidthPx(value: string | null | undefined, fallbackPx: number): number {
	const normalized = normalizeImageWidth(value);
	if (!normalized) return fallbackPx;
	const match = SIZE_VALUE_RE.exec(normalized);
	if (!match) return fallbackPx;
	const amount = Number(match[1]);
	if (!Number.isFinite(amount) || amount <= 0) return fallbackPx;
	if (match[2]!.toLowerCase() === 'px') return amount;
	return fallbackPx;
}

export function formatWidthFromPixels(
	px: number,
	config: { unit: 'px' | '%'; minWidthPx: number; minWidthPercent: number },
	containerWidthPx: number,
): string {
	const clampedPx = Math.max(config.minWidthPx, px);
	if (config.unit === '%') {
		const base = Math.max(containerWidthPx, 1);
		const percent = Math.max(config.minWidthPercent, (clampedPx / base) * 100);
		return `${Math.round(percent * 10) / 10}%`;
	}
	return `${Math.round(clampedPx)}px`;
}

export function nudgeWidth(
	current: string | null | undefined,
	delta: number,
	config: { unit: 'px' | '%'; stepPx: number; stepPercent: number; minWidthPx: number; minWidthPercent: number },
	fallbackPx: number,
	containerWidthPx: number,
): string {
	if (config.unit === '%') {
		const currentPercent = normalizeImageWidth(current)?.endsWith('%')
			? Number.parseFloat(normalizeImageWidth(current)!.slice(0, -1))
			: (Math.max(fallbackPx, 1) / Math.max(containerWidthPx, 1)) * 100;
		const next = Math.max(config.minWidthPercent, currentPercent + delta * config.stepPercent);
		return `${Math.round(next * 10) / 10}%`;
	}
	const currentPx = parseWidthPx(current, fallbackPx);
	return formatWidthFromPixels(currentPx + delta * config.stepPx, config, containerWidthPx);
}

export function modelWidthAttributeKey(): string {
	return IMAGE_WIDTH;
}
