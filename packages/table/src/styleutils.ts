// SPDX-License-Identifier: MIT

export function parseStyle(style: string | undefined): Map<string, string> {
	const out = new Map<string, string>();
	if (!style) return out;
	for (const declaration of splitCssDeclarations(style)) {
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

function splitCssDeclarations(style: string): string[] {
	const declarations: string[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let depth = 0;
	for (let i = 0; i < style.length; i++) {
		const char = style[i]!;
		if (quote) {
			current += char;
			if (char === quote && style[i - 1] !== '\\') quote = null;
			continue;
		}
		if (char === '"' || char === "'") {
			quote = char;
			current += char;
			continue;
		}
		if (char === '(') depth++;
		else if (char === ')' && depth > 0) depth--;
		if (char === ';' && depth === 0 && !isDataUriMetadataSeparator(current)) {
			declarations.push(current);
			current = '';
			continue;
		}
		current += char;
	}
	if (current) declarations.push(current);
	return declarations;
}

function isDataUriMetadataSeparator(declarationPrefix: string): boolean {
	const separator = declarationPrefix.indexOf(':');
	if (separator < 0) return false;
	const value = declarationPrefix.slice(separator + 1).trimStart().toLowerCase();
	const dataIndex = value.lastIndexOf('data:');
	if (dataIndex < 0) return false;
	return !value.slice(dataIndex).includes(',');
}

export function readStyleValue(style: string | undefined, key: string): string | null {
	return parseStyle(style).get(key.toLowerCase()) ?? null;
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

export function mergeClass(className: string | undefined, add: string[], removePrefixes: string[] = []): string {
	const tokens = (className ?? '')
		.split(/\s+/)
		.map(token => token.trim())
		.filter(Boolean)
		.filter(token => !removePrefixes.some(prefix => token === prefix || token.startsWith(prefix)));
	for (const token of add) {
		if (token && !tokens.includes(token)) tokens.push(token);
	}
	return tokens.join(' ');
}

export function normalizeCssLength(value: unknown): string | null {
	if (value === null || value === undefined || value === false) return null;
	const text = String(value).trim();
	if (!text || text === 'default') return null;
	if (/^\d+(?:\.\d+)?$/.test(text)) return `${text}px`;
	if (/^\d+(?:\.\d+)?(?:px|%|em|rem|ch|vw|vh|pt|pc|mm|cm|in|q)$/.test(text)) return text;
	return null;
}

export function normalizePositiveCssLength(value: unknown): string | null {
	const normalized = normalizeCssLength(value);
	if (!normalized) return null;
	const numeric = Number.parseFloat(normalized);
	if (!Number.isFinite(numeric) || numeric <= 0) return null;
	return normalized;
}

export function normalizeColor(value: unknown): string | null {
	if (value === null || value === undefined || value === false) return null;
	const text = String(value).trim();
	const lower = text.toLowerCase();
	if (!text || lower === 'default') return null;
	if (lower === 'windowtext') return '#000000';
	if (/^#[\da-f]{3}([\da-f]{3})?$/i.test(text)) return text;
	const rgb = normalizeRgbColor(lower);
	if (rgb) return rgb;
	const hsl = normalizeHslColor(lower);
	if (hsl) return hsl;
	if (/^[a-z]+$/i.test(text)) return lower;
	return null;
}

function normalizeRgbColor(value: string): string | null {
	const match = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/.exec(value);
	if (!match) return null;
	const channels = [Number(match[1]), Number(match[2]), Number(match[3])];
	if (channels.some(channel => !Number.isInteger(channel) || channel < 0 || channel > 255)) return null;
	const alpha = match[4];
	if (alpha === undefined) return `rgb(${channels[0]},${channels[1]},${channels[2]})`;
	const alphaNumber = Number(alpha);
	if (!Number.isFinite(alphaNumber) || alphaNumber < 0 || alphaNumber > 1) return null;
	return `rgba(${channels[0]},${channels[1]},${channels[2]},${formatAlpha(alphaNumber)})`;
}

function normalizeHslColor(value: string): string | null {
	const match = /^hsla?\(\s*(\d{1,3})(?:deg)?\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/.exec(
		value,
	);
	if (!match) return null;
	const hue = Number(match[1]);
	const saturation = Number(match[2]);
	const lightness = Number(match[3]);
	if (!Number.isInteger(hue) || hue < 0 || hue > 360) return null;
	if (!Number.isInteger(saturation) || saturation < 0 || saturation > 100) return null;
	if (!Number.isInteger(lightness) || lightness < 0 || lightness > 100) return null;
	const alpha = match[4];
	if (alpha === undefined) return `hsl(${hue},${saturation}%,${lightness}%)`;
	const alphaNumber = Number(alpha);
	if (!Number.isFinite(alphaNumber) || alphaNumber < 0 || alphaNumber > 1) return null;
	return `hsla(${hue},${saturation}%,${lightness}%,${formatAlpha(alphaNumber)})`;
}

function formatAlpha(value: number): string {
	return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
}

export function normalizeBorder(value: unknown): string | null {
	if (value === null || value === undefined || value === false) return null;
	const text = String(value).trim();
	if (!text || text === 'default') return null;
	if (text.toLowerCase() === 'none') return 'none';
	if (hasInvalidBorderWidthToken(text)) return null;
	if (!/^[#\w\s().,%+-]+$/.test(text)) return null;
	return text.replace(/\bwindowtext\b/gi, '#000000').replace(/\s+/g, ' ');
}

function hasInvalidBorderWidthToken(text: string): boolean {
	for (const token of text.split(/\s+/)) {
		const normalized = token.toLowerCase();
		if (normalized === 'infinity' || normalized === '+infinity' || normalized === '-infinity') return true;
		const match = normalized.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(?:px|em|rem|pt|pc|mm|cm|in|q)?$/);
		if (!match) continue;
		const number = Number(match[1]);
		if (!Number.isFinite(number) || number < 0) return true;
	}
	return false;
}

export function normalizeColumnWidths(value: unknown): string[] | null {
	if (!Array.isArray(value)) return null;
	const widths = value
		.map(normalizeCssLength)
		.map(width => width ?? '')
		.slice(0, 100);
	return widths.some(Boolean) ? widths : null;
}
