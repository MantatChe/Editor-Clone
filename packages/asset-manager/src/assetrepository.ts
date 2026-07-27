// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import type { AssetCategory, AssetListOptions, AssetManagerClient, AssetRecord, AssetUploadInput } from './types.js';

export class AssetRepository extends Observable {
	private _assets: AssetRecord[] = [];
	private _categories: AssetCategory[] = [];
	private _query: AssetListOptions = {};

	constructor(private readonly _client: AssetManagerClient) {
		super();
		this.set({ assets: [], categories: [], query: {} });
	}

	get assets(): readonly AssetRecord[] {
		return this._assets.map(cloneAsset);
	}

	get categories(): readonly AssetCategory[] {
		return this._categories.map(category => ({ ...category }));
	}

	get query(): AssetListOptions {
		return { ...this._query };
	}

	getAsset(assetId: string): AssetRecord | null {
		const asset = this._assets.find(item => item.id === assetId);
		return asset ? cloneAsset(asset) : null;
	}

	async refresh(options: AssetListOptions = this._query): Promise<readonly AssetRecord[]> {
		this._query = { ...options };
		const [categories, assets] = await Promise.all([
			this._client.listCategories(),
			this._client.listAssets(options),
		]);
		this._categories = categories.map(category => ({ ...category }));
		this._assets = assets.map(cloneAsset);
		this.set({ categories: this.categories, assets: this.assets, query: this.query });
		return this.assets;
	}

	async upload(input: AssetUploadInput): Promise<AssetRecord> {
		const asset = await this._client.uploadAsset(input);
		await this.refresh(this._query);
		if (!this._assets.some(item => item.id === asset.id)) {
			this._assets = [cloneAsset(asset), ...this._assets];
			this.set('assets', this.assets);
		}
		return cloneAsset(asset);
	}
}

function cloneAsset(asset: AssetRecord): AssetRecord {
	return { ...asset, variants: [...(asset.variants ?? [])] };
}
