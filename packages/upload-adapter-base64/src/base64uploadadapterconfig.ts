// SPDX-License-Identifier: MIT

export const DEFAULT_BASE64_UPLOAD_MAX_BYTES = 1_500_000;
export const DEFAULT_BASE64_UPLOAD_MIME_TYPES = [
	'image/png',
	'image/jpeg',
	'image/jpg',
	'image/gif',
	'image/webp',
] as const;

export interface Base64UploadAdapterConfig {
	readonly enabled?: boolean;
	readonly maxBytes?: number;
	readonly allowedMimeTypes?: readonly string[];
	readonly inferAltFromFilename?: boolean;
}

export interface NormalizedBase64UploadAdapterConfig {
	readonly enabled: boolean;
	readonly maxBytes: number;
	readonly allowedMimeTypes: readonly string[];
	readonly inferAltFromFilename: boolean;
}

export function readBase64UploadAdapterConfig(raw: unknown): NormalizedBase64UploadAdapterConfig {
	const value = raw && typeof raw === 'object' ? (raw as Base64UploadAdapterConfig) : {};
	return {
		enabled: value.enabled !== false,
		maxBytes: normalizeMaxBytes(value.maxBytes),
		allowedMimeTypes: normalizeMimeTypes(value.allowedMimeTypes),
		inferAltFromFilename: value.inferAltFromFilename === true,
	};
}

function normalizeMaxBytes(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_BASE64_UPLOAD_MAX_BYTES;
	return Math.max(1, Math.floor(value));
}

function normalizeMimeTypes(values: unknown): readonly string[] {
	if (!Array.isArray(values)) return DEFAULT_BASE64_UPLOAD_MIME_TYPES;
	const normalized = values
		.filter((value): value is string => typeof value === 'string')
		.map(value => value.trim().toLowerCase())
		.filter(Boolean);
	return normalized.length ? [...new Set(normalized)] : DEFAULT_BASE64_UPLOAD_MIME_TYPES;
}
