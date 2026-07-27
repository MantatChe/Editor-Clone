// SPDX-License-Identifier: MIT

import type {
	AssetServerAsset,
	AssetServerCategory,
	AssetServerControllerLike,
	AssetServerControllerOptions,
	AssetServerFileRecord,
	AssetServerListOptions,
	AssetServerUploadInput,
} from './types.js';

const DEFAULT_VARIANT_WIDTHS = [320, 640, 960, 1280] as const;

interface StoredAsset {
	readonly asset: AssetServerAsset;
	readonly bytes: Uint8Array;
}

export class AssetServerController implements AssetServerControllerLike {
	private readonly _assets = new Map<string, StoredAsset>();
	private readonly _baseUrl: string;
	private readonly _now: () => number;
	private readonly _variantWidths: readonly number[];
	private _nextId = 1;

	constructor(options: AssetServerControllerOptions = {}) {
		this._baseUrl = normalizeBaseUrl(options.baseUrl ?? '/');
		this._now = options.now ?? Date.now;
		this._variantWidths = normalizeVariantWidths(options.variantWidths ?? DEFAULT_VARIANT_WIDTHS);
	}

	listAssets(options: AssetServerListOptions = {}): readonly AssetServerAsset[] {
		const category = normalizeText(options.category)?.toLowerCase();
		const search = normalizeText(options.search)?.toLowerCase();
		let assets = [...this._assets.values()].map(item => cloneAsset(item.asset));
		if (category) assets = assets.filter(asset => asset.category.toLowerCase() === category);
		if (search) assets = assets.filter(asset => `${asset.name} ${asset.alt ?? ''}`.toLowerCase().includes(search));
		assets.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
		return assets.slice(0, options.limit ?? assets.length);
	}

	listCategories(): readonly AssetServerCategory[] {
		const counts = new Map<string, number>();
		for (const { asset } of this._assets.values())
			counts.set(asset.category, (counts.get(asset.category) ?? 0) + 1);
		return [...counts.entries()]
			.sort((a, b) => a[0].localeCompare(b[0]))
			.map(([id, count]) => ({ id, label: id, count }));
	}

	uploadAsset(input: AssetServerUploadInput): AssetServerAsset {
		assertImageUpload(input);
		const id = `asset-${this._nextId++}`;
		const createdAt = new Date(this._now()).toISOString();
		const category = normalizeText(input.category) ?? 'uncategorized';
		const filename = normalizeText(input.filename) ?? `${id}.bin`;
		const size = input.data.byteLength;
		const url = this._fileUrl(id, 'original');
		const variants = this._variantWidths.map(width => ({
			name: `${width}w`,
			url: this._fileUrl(id, `${width}w`),
			width,
			mimeType: input.mimeType,
			size,
		}));
		const asset: AssetServerAsset = {
			id,
			name: filename,
			category,
			url,
			mimeType: input.mimeType,
			alt: normalizeText(input.alt),
			size,
			createdAt,
			updatedAt: createdAt,
			variants,
		};
		this._assets.set(id, { asset, bytes: new Uint8Array(input.data) });
		return cloneAsset(asset);
	}

	getAsset(assetId: string): AssetServerAsset | null {
		const stored = this._assets.get(assetId);
		return stored ? cloneAsset(stored.asset) : null;
	}

	getFile(assetId: string, variantName = 'original'): AssetServerFileRecord | null {
		const stored = this._assets.get(assetId);
		if (!stored) return null;
		if (variantName !== 'original' && !stored.asset.variants.some(variant => variant.name === variantName))
			return null;
		return {
			asset: cloneAsset(stored.asset),
			bytes: new Uint8Array(stored.bytes),
			mimeType: stored.asset.mimeType,
		};
	}

	private _fileUrl(assetId: string, variantName: string): string {
		return `${this._baseUrl}files/${encodeURIComponent(assetId)}/${encodeURIComponent(variantName)}`;
	}
}

export function decodeAssetUploadBody(body: unknown): AssetServerUploadInput {
	if (!isRecord(body)) throw new Error('Asset upload body must be a JSON object');
	const filename = normalizeText(body.filename) ?? 'asset.bin';
	const mimeType =
		normalizeText(body.mimeType) ?? readMimeTypeFromDataUrl(body.dataUrl) ?? 'application/octet-stream';
	const data = readBytes(body);
	return { filename, mimeType, category: normalizeText(body.category), alt: normalizeText(body.alt), data };
}

function readBytes(body: Record<string, unknown>): Uint8Array {
	if (typeof body.dataUrl === 'string') return decodeDataUrl(body.dataUrl);
	if (typeof body.dataBase64 === 'string') return new Uint8Array(Buffer.from(body.dataBase64, 'base64'));
	throw new Error('Asset upload body must include dataUrl or dataBase64');
}

function decodeDataUrl(dataUrl: string): Uint8Array {
	const match = /^data:([^;,]+);base64,(.+)$/u.exec(dataUrl.trim());
	if (!match) throw new Error('Invalid asset dataUrl');
	return new Uint8Array(Buffer.from(match[2]!, 'base64'));
}

function readMimeTypeFromDataUrl(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const match = /^data:([^;,]+);base64,/u.exec(value.trim());
	return match?.[1];
}

function assertImageUpload(input: AssetServerUploadInput): void {
	if (!input.mimeType.startsWith('image/')) throw new Error('Asset server accepts image uploads only');
	if (input.data.byteLength === 0) throw new Error('Asset upload cannot be empty');
}

function normalizeText(value: unknown): string | undefined {
	if (value === null || value === undefined) return undefined;
	const text = String(value)
		.replace(/[\u0000-\u001f\u007f]/g, '')
		.trim();
	return text ? text.slice(0, 1000) : undefined;
}

function normalizeBaseUrl(value: string): string {
	const base = value.trim() || '/';
	return base.endsWith('/') ? base : `${base}/`;
}

function normalizeVariantWidths(value: readonly number[]): readonly number[] {
	const widths = value
		.map(width => (Number.isFinite(width) && width > 0 ? Math.round(width) : 0))
		.filter(Boolean)
		.sort((a, b) => a - b);
	return [...new Set(widths.length ? widths : [...DEFAULT_VARIANT_WIDTHS])];
}

function cloneAsset(asset: AssetServerAsset): AssetServerAsset {
	return { ...asset, variants: asset.variants.map(variant => ({ ...variant })) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
