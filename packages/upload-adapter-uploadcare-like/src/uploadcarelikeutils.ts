// SPDX-License-Identifier: MIT

import { normalizeImageSizes, normalizeImageSource, normalizeImageSrcset } from '@editor-clone/image';
import type { ImageUploadResult } from '@editor-clone/image';
import type { NormalizedUploadcareLikeAdapterConfig } from './uploadcarelikeconfig.js';
import type { UploadcareLikeAsset, UploadcareLikeTransformation, UploadcareLikeVariant } from './types.js';

export interface UploadcareLikeImageUploadResult extends ImageUploadResult {
	readonly asset: UploadcareLikeAsset;
	readonly variants: readonly UploadcareLikeVariant[];
}

export function normalizeUploadcareLikeAsset(raw: unknown): UploadcareLikeAsset | null {
	if (!isPlainObject(raw)) return null;
	const id = normalizeText(raw.id ?? raw.uuid ?? raw.fileId);
	const url = normalizeImageSource(raw.url ?? raw.originalUrl ?? raw.default);
	if (!id || !url) return null;
	const variants = Array.isArray(raw.variants)
		? raw.variants
				.map(normalizeUploadcareLikeVariant)
				.filter((variant): variant is UploadcareLikeVariant => Boolean(variant))
		: [];
	return {
		id,
		url,
		name: normalizeText(raw.name ?? raw.filename),
		mimeType: normalizeText(raw.mimeType ?? raw.contentType),
		size: normalizePositiveInteger(raw.size),
		width: normalizePositiveInteger(raw.width),
		height: normalizePositiveInteger(raw.height),
		alt: normalizeText(raw.alt),
		cdnBaseUrl: normalizeText(raw.cdnBaseUrl),
		variants,
	};
}

export function createUploadcareLikeImageResult(
	asset: UploadcareLikeAsset,
	config: NormalizedUploadcareLikeAdapterConfig,
): UploadcareLikeImageUploadResult {
	const normalizedAsset = normalizeUploadcareLikeAsset(asset);
	if (!normalizedAsset) throw new Error('Uploadcare-like provider returned an invalid asset');
	const generated = config.transformations
		.map(transformation => createVariantFromTransformation(normalizedAsset, transformation, config))
		.filter((variant): variant is UploadcareLikeVariant => Boolean(variant));
	const variants = mergeVariants([...(normalizedAsset.variants ?? []), ...generated]);
	const src =
		normalizeImageSource(config.provider?.buildCdnUrl?.(normalizedAsset)) ??
		buildConfiguredCdnUrl(normalizedAsset, undefined, config) ??
		normalizedAsset.url;
	const srcset = createUploadcareLikeSrcset(variants);
	const sizes = normalizeImageSizes(srcset ? config.defaultSizes : undefined) ?? undefined;
	return {
		src,
		alt: normalizeText(normalizedAsset.alt ?? normalizedAsset.name) ?? undefined,
		srcset: srcset ?? undefined,
		sizes,
		asset: normalizedAsset,
		variants,
	};
}

export function createUploadcareLikeSrcset(variants: readonly UploadcareLikeVariant[]): string | null {
	const srcset = variants
		.map(variant => {
			const url = normalizeImageSource(variant.url);
			const width = normalizePositiveInteger(variant.width);
			return url && width ? `${url} ${width}w` : null;
		})
		.filter((item): item is string => Boolean(item))
		.join(', ');
	return normalizeImageSrcset(srcset);
}

export function buildConfiguredCdnUrl(
	asset: UploadcareLikeAsset,
	transformation: UploadcareLikeTransformation | undefined,
	config: Pick<NormalizedUploadcareLikeAdapterConfig, 'cdnBaseUrl'>,
): string | null {
	const base = normalizeText(asset.cdnBaseUrl) ?? normalizeText(config.cdnBaseUrl);
	if (!base) return transformation ? null : normalizeImageSource(asset.url);
	try {
		const url = new URL(`${encodeURIComponent(asset.id)}/`, base.endsWith('/') ? base : `${base}/`);
		if (transformation?.width) url.searchParams.set('w', String(transformation.width));
		if (transformation?.height) url.searchParams.set('h', String(transformation.height));
		if (transformation?.format) url.searchParams.set('fm', transformation.format);
		if (transformation?.quality) url.searchParams.set('q', String(transformation.quality));
		if (transformation?.fit) url.searchParams.set('fit', transformation.fit);
		return normalizeImageSource(url.toString());
	} catch {
		return null;
	}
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

function createVariantFromTransformation(
	asset: UploadcareLikeAsset,
	transformation: UploadcareLikeTransformation,
	config: NormalizedUploadcareLikeAdapterConfig,
): UploadcareLikeVariant | null {
	const url =
		normalizeImageSource(config.provider?.buildCdnUrl?.(asset, transformation)) ??
		buildConfiguredCdnUrl(asset, transformation, config);
	if (!url) return null;
	const width = normalizePositiveInteger(transformation.width);
	return {
		name: transformation.name ?? (width ? `${width}w` : 'transformed'),
		url,
		width,
		height: normalizePositiveInteger(transformation.height),
		mimeType: asset.mimeType,
	};
}

function mergeVariants(variants: readonly UploadcareLikeVariant[]): readonly UploadcareLikeVariant[] {
	const byWidth = new Map<number, UploadcareLikeVariant>();
	const withoutWidth: UploadcareLikeVariant[] = [];
	for (const variant of variants) {
		const normalized = normalizeUploadcareLikeVariant(variant);
		if (!normalized) continue;
		const width = normalizePositiveInteger(normalized.width);
		if (width) byWidth.set(width, normalized);
		else withoutWidth.push(normalized);
	}
	return [...withoutWidth, ...[...byWidth.entries()].sort((a, b) => a[0] - b[0]).map(([, variant]) => variant)];
}

function normalizeUploadcareLikeVariant(raw: unknown): UploadcareLikeVariant | null {
	if (!isPlainObject(raw)) return null;
	const url = normalizeImageSource(raw.url);
	if (!url) return null;
	return {
		name: normalizeText(raw.name),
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
