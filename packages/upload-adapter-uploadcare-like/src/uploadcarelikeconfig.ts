// SPDX-License-Identifier: MIT

import type { UploadcareLikePicker, UploadcareLikeProvider, UploadcareLikeTransformation } from './types.js';

export const DEFAULT_UPLOADCARE_LIKE_MAX_BYTES = 10_000_000;
export const DEFAULT_UPLOADCARE_LIKE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'];
export const DEFAULT_UPLOADCARE_LIKE_TRANSFORMATIONS: readonly UploadcareLikeTransformation[] = [
	{ name: '320w', width: 320 },
	{ name: '640w', width: 640 },
	{ name: '960w', width: 960 },
];
export const DEFAULT_UPLOADCARE_LIKE_SIZES = '(max-width: 960px) 100vw, 960px';

export interface UploadcareLikeAdapterConfig {
	readonly enabled?: boolean;
	readonly apiBaseUrl?: string;
	readonly cdnBaseUrl?: string;
	readonly publicKey?: string;
	readonly headers?: Record<string, string>;
	readonly withCredentials?: boolean;
	readonly maxBytes?: number;
	readonly allowedMimeTypes?: readonly string[];
	readonly transformations?: readonly UploadcareLikeTransformation[];
	readonly defaultSizes?: string;
	readonly provider?: UploadcareLikeProvider;
	readonly picker?: UploadcareLikePicker;
}

export interface NormalizedUploadcareLikeAdapterConfig {
	readonly enabled: boolean;
	readonly apiBaseUrl?: string;
	readonly cdnBaseUrl?: string;
	readonly publicKey?: string;
	readonly headers: Readonly<Record<string, string>>;
	readonly withCredentials: boolean;
	readonly maxBytes: number;
	readonly allowedMimeTypes: readonly string[];
	readonly transformations: readonly UploadcareLikeTransformation[];
	readonly defaultSizes: string;
	readonly provider?: UploadcareLikeProvider;
	readonly picker?: UploadcareLikePicker;
}

export function readUploadcareLikeAdapterConfig(raw: unknown): NormalizedUploadcareLikeAdapterConfig {
	const value = raw && typeof raw === 'object' ? (raw as UploadcareLikeAdapterConfig) : {};
	return {
		enabled: value.enabled !== false,
		apiBaseUrl: normalizeNonEmptyString(value.apiBaseUrl),
		cdnBaseUrl: normalizeNonEmptyString(value.cdnBaseUrl),
		publicKey: normalizeNonEmptyString(value.publicKey),
		headers: normalizeStringRecord(value.headers),
		withCredentials: value.withCredentials === true,
		maxBytes: normalizePositiveNumber(value.maxBytes, DEFAULT_UPLOADCARE_LIKE_MAX_BYTES),
		allowedMimeTypes: normalizeMimeTypes(value.allowedMimeTypes),
		transformations: normalizeTransformations(value.transformations),
		defaultSizes: normalizeNonEmptyString(value.defaultSizes) ?? DEFAULT_UPLOADCARE_LIKE_SIZES,
		provider: isProviderLike(value.provider) ? value.provider : undefined,
		picker: typeof value.picker === 'function' ? value.picker : undefined,
	};
}

function normalizeTransformations(value: unknown): readonly UploadcareLikeTransformation[] {
	if (!Array.isArray(value)) return DEFAULT_UPLOADCARE_LIKE_TRANSFORMATIONS;
	const normalized = value
		.map(item => normalizeTransformation(item))
		.filter((item): item is UploadcareLikeTransformation => Boolean(item));
	return normalized.length ? normalized : DEFAULT_UPLOADCARE_LIKE_TRANSFORMATIONS;
}

function normalizeTransformation(value: unknown): UploadcareLikeTransformation | null {
	if (!isPlainObject(value)) return null;
	const width = normalizeOptionalPositiveInteger(value.width);
	const height = normalizeOptionalPositiveInteger(value.height);
	const quality = normalizeOptionalPositiveInteger(value.quality);
	const name = normalizeNonEmptyString(value.name);
	const format = normalizeNonEmptyString(value.format);
	const fit = normalizeNonEmptyString(value.fit);
	if (!width && !height && !format && !quality && !fit) return null;
	return { name, width, height, format, quality, fit };
}

function normalizeNonEmptyString(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const normalized = value.trim();
	return normalized ? normalized : undefined;
}

function normalizePositiveNumber(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function normalizeOptionalPositiveInteger(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined;
}

function normalizeMimeTypes(value: unknown): readonly string[] {
	if (!Array.isArray(value)) return DEFAULT_UPLOADCARE_LIKE_MIME_TYPES;
	const normalized = value
		.map(item => normalizeNonEmptyString(item)?.toLowerCase())
		.filter((item): item is string => Boolean(item));
	return normalized.length ? [...new Set(normalized)] : DEFAULT_UPLOADCARE_LIKE_MIME_TYPES;
}

function normalizeStringRecord(value: unknown): Record<string, string> {
	if (!isPlainObject(value)) return {};
	const out: Record<string, string> = {};
	for (const [rawKey, rawValue] of Object.entries(value)) {
		const key = rawKey.trim();
		if (!key || rawValue === undefined || rawValue === null) continue;
		out[key] = String(rawValue);
	}
	return out;
}

function isProviderLike(value: unknown): value is UploadcareLikeProvider {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as UploadcareLikeProvider).uploadFile === 'function'
	);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}
