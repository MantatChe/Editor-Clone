// SPDX-License-Identifier: MIT

import type { ImageSourcePolicy } from './imagesourcepolicy.js';
import { isImageSourceAllowedByPolicy } from './imagesourcepolicy.js';

const SUPPORTED_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i;
const BLOCKED_SCHEME_RE = /^(?:javascript|vbscript):/i;
const URL_SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const SRCSET_WIDTH_DESCRIPTOR_RE = /^(\d+)w$/;
const SRCSET_DENSITY_DESCRIPTOR_RE = /^(\d+(?:\.\d+)?)x$/;
const MAX_IMAGE_SOURCE_LENGTH = 2_000_000;
const MAX_DATA_IMAGE_SOURCE_LENGTH = 6 * 1024 * 1024;

/** Returns a safe image source string, or null when the source must be rejected. */
export function normalizeImageSource(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const src = value.trim();
	if (!src) return null;
	if (isSupportedBase64ImageSource(src)) {
		const normalized = src.replace(/\s+/g, '');
		return normalized.length <= MAX_DATA_IMAGE_SOURCE_LENGTH ? normalized : null;
	}
	if (src.length > MAX_IMAGE_SOURCE_LENGTH) return null;
	if (BLOCKED_SCHEME_RE.test(src)) return null;
	if (URL_SCHEME_RE.test(src)) {
		try {
			const url = new URL(src);
			if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'blob:') {
				return encodeImageSourceUrlDelimiters(src);
			}
			return null;
		} catch {
			return null;
		}
	}
	if (src.startsWith('/') || src.startsWith('./') || src.startsWith('../')) return encodeImageSourceUrlDelimiters(src);
	return null;
}

function encodeImageSourceUrlDelimiters(src: string): string {
	return src.replace(/[<>]/g, character => (character === '<' ? '%3C' : '%3E'));
}

export function normalizeImageSourceWithPolicy(
	value: unknown,
	policy: ImageSourcePolicy | null | undefined,
): string | null {
	const src = normalizeImageSource(value);
	if (!src) return null;
	return isImageSourceAllowedByPolicy(src, policy) ? src : null;
}

/** Returns a safe longdesc URL/reference, or null when it must be rejected. */
export function normalizeImageLongdesc(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const longdesc = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
	if (!longdesc || longdesc.length > 2000) return null;
	if (BLOCKED_SCHEME_RE.test(longdesc) || /<|>/u.test(longdesc)) return null;
	if (URL_SCHEME_RE.test(longdesc)) {
		try {
			const url = new URL(longdesc);
			if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'blob:') return longdesc;
			return null;
		} catch {
			return null;
		}
	}
	if (longdesc.startsWith('/') || longdesc.startsWith('./') || longdesc.startsWith('../') || longdesc.startsWith('#')) {
		return longdesc;
	}
	return null;
}

export function isSupportedBase64ImageSource(value: string): boolean {
	return SUPPORTED_DATA_IMAGE_RE.test(value.trim());
}

export function normalizeAltText(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	const alt = String(value)
		.replace(/[\u0000-\u001f\u007f]/g, '')
		.trim();
	return alt ? alt.slice(0, 1000) : null;
}

export function normalizeImageSrcset(value: unknown, policy?: ImageSourcePolicy | null): string | null {
	const candidates =
		typeof value === 'string'
			? splitSrcsetCandidates(value)
					.map(candidate => normalizeSrcsetCandidate(candidate, policy))
					.filter((candidate): candidate is string => Boolean(candidate))
			: normalizeSrcsetMap(value, policy);
	const unique = [...new Set(candidates)];
	return unique.length ? unique.join(', ') : null;
}

export function normalizeImageSizes(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const sizes = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
	if (!sizes || sizes.length > 1000) return null;
	if (BLOCKED_SCHEME_RE.test(sizes) || /<|>/.test(sizes)) return null;
	return sizes;
}

export function normalizeImageLoading(value: unknown): 'lazy' | 'eager' | null {
	if (typeof value !== 'string') return null;
	const loading = value.trim().toLowerCase();
	return loading === 'lazy' || loading === 'eager' ? loading : null;
}

/** Normalizes HTML image width/height attributes to safe positive integer or px strings. */
export function normalizeImageDimensionAttribute(value: unknown): string | null {
	if (typeof value !== 'string' && typeof value !== 'number') return null;
	const raw = String(value).trim();
	const match = /^(\d{1,6})(px)?$/iu.exec(raw);
	if (!match) return null;
	const number = Number.parseInt(match[1]!, 10);
	if (!Number.isSafeInteger(number) || number <= 0) return null;
	return match[2] ? `${number}px` : String(number);
}

function normalizeSrcsetCandidate(raw: string, policy?: ImageSourcePolicy | null): string | null {
	const parts = raw.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0 || parts.length > 2) return null;
	const url = normalizeImageSourceWithPolicy(parts[0], policy);
	if (!url) return null;
	if (parts.length === 1) return url;
	const descriptor = parts[1]!;
	if (!isValidSrcsetDescriptor(descriptor)) return null;
	return `${url} ${descriptor}`;
}

function splitSrcsetCandidates(value: string): string[] {
	const candidates: string[] = [];
	let current = '';

	for (const char of value) {
		if (char === ',' && !isDataImageMetadataPrefix(current)) {
			candidates.push(current);
			current = '';
			continue;
		}

		current += char;
	}

	candidates.push(current);
	return candidates;
}

function isDataImageMetadataPrefix(candidatePrefix: string): boolean {
	return /^data:image\/(?:png|jpeg|jpg|gif|webp);base64$/i.test(candidatePrefix.trim());
}

function normalizeSrcsetMap(value: unknown, policy?: ImageSourcePolicy | null): string[] {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
	const candidates: string[] = [];
	for (const [rawDescriptor, rawSource] of Object.entries(value)) {
		const source = normalizeImageSourceWithPolicy(rawSource, policy);
		const descriptor = normalizeSrcsetDescriptor(rawDescriptor);
		if (!source || !descriptor) continue;
		candidates.push(`${source} ${descriptor}`);
	}
	return candidates;
}

function normalizeSrcsetDescriptor(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	const descriptor = raw.trim();
	if (isValidSrcsetDescriptor(descriptor)) return descriptor;
	if (/^\d+$/.test(descriptor)) {
		const widthDescriptor = `${descriptor}w`;
		return isValidSrcsetDescriptor(widthDescriptor) ? widthDescriptor : null;
	}
	return null;
}

function isValidSrcsetDescriptor(descriptor: string): boolean {
	const width = SRCSET_WIDTH_DESCRIPTOR_RE.exec(descriptor);
	if (width) return Number.parseInt(width[1]!, 10) > 0;
	const density = SRCSET_DENSITY_DESCRIPTOR_RE.exec(descriptor);
	if (density) return Number.parseFloat(density[1]!) > 0;
	return false;
}
