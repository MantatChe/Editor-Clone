// SPDX-License-Identifier: MIT

export interface AssetServerVariant {
	readonly name: string;
	readonly url: string;
	readonly width?: number;
	readonly height?: number;
	readonly mimeType?: string;
	readonly size?: number;
}

export interface AssetServerAsset {
	readonly id: string;
	readonly name: string;
	readonly category: string;
	readonly url: string;
	readonly mimeType: string;
	readonly alt?: string;
	readonly width?: number;
	readonly height?: number;
	readonly size?: number;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly variants: readonly AssetServerVariant[];
}

export interface AssetServerCategory {
	readonly id: string;
	readonly label: string;
	readonly count: number;
}

export interface AssetServerListOptions {
	readonly category?: string;
	readonly search?: string;
	readonly limit?: number;
}

export interface AssetServerUploadInput {
	readonly filename: string;
	readonly mimeType: string;
	readonly category?: string;
	readonly alt?: string;
	readonly data: Uint8Array;
}

export interface AssetServerControllerOptions {
	readonly baseUrl?: string;
	readonly now?: () => number;
	readonly variantWidths?: readonly number[];
}

export interface AssetServerFileRecord {
	readonly asset: AssetServerAsset;
	readonly bytes: Uint8Array;
	readonly mimeType: string;
}

export interface AssetFastifyServerOptions extends AssetServerControllerOptions {
	readonly controller?: AssetServerControllerLike;
	readonly logger?: boolean;
}

export interface AssetServerControllerLike {
	listAssets(options?: AssetServerListOptions): readonly AssetServerAsset[];
	listCategories(): readonly AssetServerCategory[];
	uploadAsset(input: AssetServerUploadInput): AssetServerAsset;
	getAsset(assetId: string): AssetServerAsset | null;
	getFile(assetId: string, variantName?: string): AssetServerFileRecord | null;
}
