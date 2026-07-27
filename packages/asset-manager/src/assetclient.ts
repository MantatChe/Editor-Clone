// SPDX-License-Identifier: MIT

import { normalizeAssetCategory, normalizeAssetRecord } from './assetutils.js';
import type { AssetCategory, AssetListOptions, AssetManagerClient, AssetRecord, AssetUploadInput } from './types.js';

export class HttpAssetManagerClient implements AssetManagerClient {
	constructor(private readonly _endpoint: string) {}

	async listAssets(options: AssetListOptions = {}): Promise<readonly AssetRecord[]> {
		const url = this._url('/assets');
		appendQuery(url, options);
		const json = await fetchJson(url, { method: 'GET' });
		return readArrayPayload(json, 'assets').map(normalizeAssetRecord).filter(isPresent);
	}

	async listCategories(): Promise<readonly AssetCategory[]> {
		const json = await fetchJson(this._url('/categories'), { method: 'GET' });
		return readArrayPayload(json, 'categories').map(normalizeAssetCategory).filter(isPresent);
	}

	async uploadAsset(input: AssetUploadInput): Promise<AssetRecord> {
		const dataUrl = await readFileAsDataUrl(input.file);
		const json = await fetchJson(this._url('/assets'), {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				filename: input.file.name,
				mimeType: input.file.type,
				category: input.category,
				alt: input.alt,
				dataUrl,
			}),
		});
		const asset = normalizeAssetRecord(isRecord(json) ? (json.asset ?? json) : json);
		if (!asset) throw new Error('Asset upload response did not contain a valid asset');
		return asset;
	}

	private _url(path: string): URL {
		return new URL(path.replace(/^\//u, ''), this._endpoint.endsWith('/') ? this._endpoint : `${this._endpoint}/`);
	}
}

export class InMemoryAssetManagerClient implements AssetManagerClient {
	private readonly _assets = new Map<string, AssetRecord>();
	private _nextId = 1;

	constructor(assets: readonly AssetRecord[] = []) {
		for (const asset of assets) this.upsert(asset);
	}

	async listAssets(options: AssetListOptions = {}): Promise<readonly AssetRecord[]> {
		const category = options.category?.trim().toLowerCase();
		const search = options.search?.trim().toLowerCase();
		let assets = [...this._assets.values()];
		if (category) assets = assets.filter(asset => asset.category.toLowerCase() === category);
		if (search) assets = assets.filter(asset => `${asset.name} ${asset.alt ?? ''}`.toLowerCase().includes(search));
		return assets.slice(0, options.limit ?? assets.length).map(cloneAsset);
	}

	async listCategories(): Promise<readonly AssetCategory[]> {
		const counts = new Map<string, number>();
		for (const asset of this._assets.values()) counts.set(asset.category, (counts.get(asset.category) ?? 0) + 1);
		return [...counts.entries()]
			.sort((a, b) => a[0].localeCompare(b[0]))
			.map(([id, count]) => ({ id, label: id, count }));
	}

	async uploadAsset(input: AssetUploadInput): Promise<AssetRecord> {
		const id = `asset-${this._nextId++}`;
		const url = `blob:editor-clone-asset-${id}`;
		const asset: AssetRecord = {
			id,
			name: input.file.name || id,
			category: input.category?.trim() || 'uncategorized',
			url,
			mimeType: input.file.type || 'image/png',
			alt: input.alt,
			size: input.file.size,
			variants: [],
		};
		this.upsert(asset);
		return cloneAsset(asset);
	}

	upsert(asset: AssetRecord): void {
		const normalized = normalizeAssetRecord(asset);
		if (!normalized) throw new Error('Invalid asset');
		this._assets.set(normalized.id, cloneAsset(normalized));
	}
}

function appendQuery(url: URL, options: AssetListOptions): void {
	if (options.category) url.searchParams.set('category', options.category);
	if (options.search) url.searchParams.set('search', options.search);
	if (options.limit) url.searchParams.set('limit', String(options.limit));
}

async function fetchJson(url: URL, init: RequestInit): Promise<unknown> {
	const response = await fetch(url, init);
	if (!response.ok) throw new Error(`Asset manager request failed with HTTP ${response.status}`);
	return response.json() as Promise<unknown>;
}

function readArrayPayload(raw: unknown, key: string): unknown[] {
	if (Array.isArray(raw)) return raw;
	if (isRecord(raw) && Array.isArray(raw[key])) return raw[key] as unknown[];
	return [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPresent<T>(value: T | null | undefined): value is T {
	return value !== null && value !== undefined;
}

function cloneAsset(asset: AssetRecord): AssetRecord {
	return { ...asset, variants: [...(asset.variants ?? [])] };
}

function readFileAsDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.addEventListener('load', () => resolve(String(reader.result ?? '')));
		reader.addEventListener('error', () => reject(new Error('Failed to read asset file')));
		reader.readAsDataURL(file);
	});
}
