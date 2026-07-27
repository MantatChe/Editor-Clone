// SPDX-License-Identifier: MIT

export const DEFAULT_SIMPLE_UPLOAD_FIELD_NAME = 'upload';
export const DEFAULT_SIMPLE_UPLOAD_MAX_BYTES = 10_000_000;
export const DEFAULT_SIMPLE_UPLOAD_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'];

export type SimpleUploadHeaderValue = string | (() => string | Promise<string>);

export interface SimpleUploadAdapterConfig {
	readonly enabled?: boolean;
	readonly uploadUrl?: string;
	readonly fieldName?: string;
	readonly headers?: Record<string, SimpleUploadHeaderValue>;
	readonly withCredentials?: boolean;
	readonly maxBytes?: number;
	readonly allowedMimeTypes?: readonly string[];
	readonly extraFormData?: Record<string, string | Blob>;
}

export interface NormalizedSimpleUploadAdapterConfig {
	readonly enabled: boolean;
	readonly uploadUrl?: string;
	readonly fieldName: string;
	readonly headers: Readonly<Record<string, SimpleUploadHeaderValue>>;
	readonly withCredentials: boolean;
	readonly maxBytes: number;
	readonly allowedMimeTypes: readonly string[];
	readonly extraFormData: Readonly<Record<string, string | Blob>>;
}

export function readSimpleUploadAdapterConfig(raw: unknown): NormalizedSimpleUploadAdapterConfig {
	const value = raw && typeof raw === 'object' ? (raw as SimpleUploadAdapterConfig) : {};
	return {
		enabled: value.enabled !== false,
		uploadUrl: normalizeNonEmptyString(value.uploadUrl),
		fieldName: normalizeNonEmptyString(value.fieldName) ?? DEFAULT_SIMPLE_UPLOAD_FIELD_NAME,
		headers: normalizeHeaders(value.headers),
		withCredentials: value.withCredentials === true,
		maxBytes: normalizePositiveNumber(value.maxBytes, DEFAULT_SIMPLE_UPLOAD_MAX_BYTES),
		allowedMimeTypes: normalizeMimeTypes(value.allowedMimeTypes),
		extraFormData: normalizeExtraFormData(value.extraFormData),
	};
}

function normalizeNonEmptyString(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const normalized = value.trim();
	return normalized ? normalized : undefined;
}

function normalizePositiveNumber(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function normalizeMimeTypes(value: unknown): readonly string[] {
	if (!Array.isArray(value)) return DEFAULT_SIMPLE_UPLOAD_MIME_TYPES;
	const normalized = value
		.map(item => normalizeNonEmptyString(item)?.toLowerCase())
		.filter((item): item is string => Boolean(item));
	return normalized.length ? [...new Set(normalized)] : DEFAULT_SIMPLE_UPLOAD_MIME_TYPES;
}

function normalizeHeaders(value: unknown): Record<string, SimpleUploadHeaderValue> {
	if (!isPlainObject(value)) return {};
	const out: Record<string, SimpleUploadHeaderValue> = {};
	for (const [rawKey, rawValue] of Object.entries(value)) {
		const key = rawKey.trim();
		if (!key || rawValue === undefined || rawValue === null) continue;
		out[key] = typeof rawValue === 'function' ? (rawValue as SimpleUploadHeaderValue) : String(rawValue);
	}
	return out;
}

function normalizeExtraFormData(value: unknown): Record<string, string | Blob> {
	if (!isPlainObject(value)) return {};
	const out: Record<string, string | Blob> = {};
	for (const [rawKey, rawValue] of Object.entries(value)) {
		const key = rawKey.trim();
		if (!key || rawValue === undefined || rawValue === null) continue;
		out[key] = rawValue instanceof Blob ? rawValue : String(rawValue);
	}
	return out;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}
