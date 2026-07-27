// SPDX-License-Identifier: MIT

export { default as AssetManager } from './assetmanager.js';
export { default as AssetManagerEditing, readAssetManagerConfig } from './assetmanagerediting.js';
export { default as AssetManagerUI, ASSET_MANAGER_COMPONENT } from './assetmanagerui.js';
export { default as AssetManagerView } from './assetmanagerview.js';
export { AssetRepository } from './assetrepository.js';
export { HttpAssetManagerClient, InMemoryAssetManagerClient } from './assetclient.js';
export {
	default as InsertAssetImageCommand,
	type InsertAssetImageOptions,
} from './commands/insertassetimagecommand.js';
export { default as UploadAssetCommand, type UploadAssetCommandOptions } from './commands/uploadassetcommand.js';
export {
	DEFAULT_ASSET_CATEGORY,
	DEFAULT_ASSET_SIZES,
	createAssetImageAttributes,
	createResponsiveSrcset,
	normalizeAssetCategory,
	normalizeAssetRecord,
	normalizePositiveInteger,
	normalizeText,
} from './assetutils.js';
export type {
	AssetCategory,
	AssetListOptions,
	AssetManagerClient,
	AssetManagerConfig,
	AssetRecord,
	AssetUploadInput,
	AssetVariant,
} from './types.js';
