// SPDX-License-Identifier: MIT

export interface AssetVariant {
	readonly name: string;
	readonly url: string;
	readonly width?: number;
	readonly height?: number;
	readonly mimeType?: string;
	readonly size?: number;
}

export interface AssetRecord {
	readonly id: string;
	readonly name: string;
	readonly category: string;
	readonly url: string;
	readonly mimeType: string;
	readonly alt?: string;
	readonly width?: number;
	readonly height?: number;
	readonly size?: number;
	readonly createdAt?: string;
	readonly updatedAt?: string;
	readonly variants?: readonly AssetVariant[];
}

export interface AssetCategory {
	readonly id: string;
	readonly label: string;
	readonly count?: number;
}

export interface AssetListOptions {
	readonly category?: string;
	readonly search?: string;
	readonly limit?: number;
}

export interface AssetUploadInput {
	readonly file: File;
	readonly category?: string;
	readonly alt?: string;
}

export interface AssetManagerClient {
	listAssets(options?: AssetListOptions): Promise<readonly AssetRecord[]>;
	listCategories(): Promise<readonly AssetCategory[]>;
	uploadAsset(input: AssetUploadInput): Promise<AssetRecord>;
}

export interface AssetManagerConfig {
	readonly endpoint?: string;
	readonly client?: AssetManagerClient;
	readonly container?: HTMLElement | null;
	readonly defaultCategory?: string;
	readonly defaultSizes?: string;
	readonly autoLoad?: boolean;
}
