// SPDX-License-Identifier: MIT

const WIDTH_VALUE_RE = /^(\d+(?:\.\d+)?)(px|%)$/i;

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

/** Reads a canonical media embed width string from a view wrapper or iframe. */
export function readMediaEmbedWidthFromViewElement(element: { getAttribute(name: string): unknown }): string | null {
	const widthAttr = element.getAttribute('width');
	if (typeof widthAttr === 'string') {
		const normalized = normalizeMediaEmbedWidth(widthAttr.trim());
		if (normalized) return normalized;
	}
	const style = element.getAttribute('style');
	if (typeof style !== 'string') return null;
	const match = style.match(/(?:^|;)\s*width\s*:\s*([^;]+)/i);
	if (!match?.[1]) return null;
	return normalizeMediaEmbedWidth(match[1].trim());
}

export function normalizeMediaEmbedWidth(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	if (typeof value !== 'string') return null;
	const token = value.trim();
	const match = WIDTH_VALUE_RE.exec(token);
	if (!match) return null;
	return `${match[1]}${match[2]!.toLowerCase()}`;
}

export function parseWidthPx(value: string | null | undefined, fallbackPx: number): number {
	const normalized = normalizeMediaEmbedWidth(value);
	if (!normalized) return fallbackPx;
	const match = WIDTH_VALUE_RE.exec(normalized);
	if (!match) return fallbackPx;
	const amount = Number(match[1]);
	if (!Number.isFinite(amount)) return fallbackPx;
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
		const normalized = normalizeMediaEmbedWidth(current);
		const currentPercent = normalized?.endsWith('%')
			? Number.parseFloat(normalized.slice(0, -1))
			: (Math.max(fallbackPx, 1) / Math.max(containerWidthPx, 1)) * 100;
		const next = Math.max(config.minWidthPercent, currentPercent + delta * config.stepPercent);
		return `${Math.round(next * 10) / 10}%`;
	}
	const currentPx = parseWidthPx(current, fallbackPx);
	return formatWidthFromPixels(currentPx + delta * config.stepPx, config, containerWidthPx);
}
