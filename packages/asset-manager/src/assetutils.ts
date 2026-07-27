// SPDX-License-Identifier: MIT

import { normalizeImageSizes, normalizeImageSource } from '@editor-clone/image';
import type { AssetCategory, AssetRecord, AssetVariant } from './types.js';

export const DEFAULT_ASSET_CATEGORY = 'uncategorized';
export const DEFAULT_ASSET_SIZES = '(max-width: 800px) 100vw, 800px';

export function normalizeAssetRecord(raw: unknown): AssetRecord | null {
	if (!isPlainObject(raw)) return null;
	const id = normalizeText(raw.id);
	const url = normalizeImageSource(raw.url);
	const mimeType = normalizeText(raw.mimeType) ?? '';
	if (!id || !url || !mimeType.startsWith('image/')) return null;
	const name = normalizeText(raw.name) ?? id;
	const category = normalizeText(raw.category) ?? DEFAULT_ASSET_CATEGORY;
	const variants = Array.isArray(raw.variants)
		? raw.variants.map(normalizeAssetVariant).filter((variant): variant is AssetVariant => Boolean(variant))
		: [];
	return {
		id,
		name,
		category,
		url,
		mimeType,
		alt: normalizeText(raw.alt),
		width: normalizePositiveInteger(raw.width),
		height: normalizePositiveInteger(raw.height),
		size: normalizePositiveInteger(raw.size),
		createdAt: normalizeText(raw.createdAt),
		updatedAt: normalizeText(raw.updatedAt),
		variants,
	};
}

export function normalizeAssetCategory(raw: unknown): AssetCategory | null {
	if (!isPlainObject(raw)) return null;
	const id = normalizeText(raw.id);
	if (!id) return null;
	return { id, label: normalizeText(raw.label) ?? id, count: normalizePositiveInteger(raw.count) };
}

export function createAssetImageAttributes(
	asset: AssetRecord,
	options: { readonly alt?: string; readonly sizes?: string } = {},
): { readonly src: string; readonly alt?: string; readonly srcset?: string; readonly sizes?: string } {
	const srcset = createResponsiveSrcset(asset.variants ?? []);
	const sizes =
		normalizeImageSizes(options.sizes) ??
		normalizeImageSizes(srcset ? DEFAULT_ASSET_SIZES : undefined) ??
		undefined;
	return {
		src: asset.url,
		alt: normalizeText(options.alt) ?? normalizeText(asset.alt) ?? asset.name,
		srcset: srcset ?? undefined,
		sizes: srcset ? sizes : undefined,
	};
}

export function createResponsiveSrcset(variants: readonly AssetVariant[]): string | null {
	const parts = variants
		.map(variant => {
			const url = normalizeImageSource(variant.url);
			const width = normalizePositiveInteger(variant.width);
			if (!url || !width) return null;
			return { url, width };
		})
		.filter((item): item is { readonly url: string; readonly width: number } => Boolean(item))
		.sort((a, b) => a.width - b.width);
	const byWidth = new Map<number, string>();
	for (const part of parts) byWidth.set(part.width, part.url);
	const srcset = [...byWidth.entries()].map(([width, url]) => `${url} ${width}w`).join(', ');
	return srcset || null;
}

export function normalizeText(value: unknown, maxLength = 1000): string | undefined {
	if (value === null || value === undefined) return undefined;
	const text = String(value)
		.replace(/[\u0000-\u001f\u007f]/g, '')
		.trim();
	return text ? text.slice(0, maxLength) : undefined;
}

export function normalizePositiveInteger(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined;
}

function normalizeAssetVariant(raw: unknown): AssetVariant | null {
	if (!isPlainObject(raw)) return null;
	const name = normalizeText(raw.name) ?? 'variant';
	const url = normalizeImageSource(raw.url);
	if (!url) return null;
	return {
		name,
		url,
		width: normalizePositiveInteger(raw.width),
		height: normalizePositiveInteger(raw.height),
		mimeType: normalizeText(raw.mimeType),
		size: normalizePositiveInteger(raw.size),
	};
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}
