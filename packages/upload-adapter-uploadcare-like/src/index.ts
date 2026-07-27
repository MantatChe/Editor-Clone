// SPDX-License-Identifier: MIT

export { default as UploadcareLikeAdapter } from './uploadcarelikeadapterplugin.js';
export { UploadcareLikeImageUploadAdapter, assertAllowedImage } from './uploadcarelikeadapter.js';
export {
	DEFAULT_UPLOADCARE_LIKE_MAX_BYTES,
	DEFAULT_UPLOADCARE_LIKE_MIME_TYPES,
	DEFAULT_UPLOADCARE_LIKE_SIZES,
	DEFAULT_UPLOADCARE_LIKE_TRANSFORMATIONS,
	readUploadcareLikeAdapterConfig,
	type NormalizedUploadcareLikeAdapterConfig,
	type UploadcareLikeAdapterConfig,
} from './uploadcarelikeconfig.js';
export {
	createUploadcareLikeAdapterFactory,
	createUploadcareLikeProvider,
	isUploadcareLikeAdapterFactory,
} from './uploadcarelikefactory.js';
export { HttpUploadcareLikeProvider, readAssetPayload } from './httpuploadcarelikeprovider.js';
export {
	buildConfiguredCdnUrl,
	createUploadcareLikeImageResult,
	createUploadcareLikeSrcset,
	normalizePositiveInteger,
	normalizeText,
	normalizeUploadcareLikeAsset,
	type UploadcareLikeImageUploadResult,
} from './uploadcarelikeutils.js';
export {
	default as OpenUploadcareLikePickerCommand,
	type OpenUploadcareLikePickerOptions,
	type OpenUploadcareLikePickerResult,
} from './commands/openuploadcarelikepickercommand.js';
export type {
	UploadcareLikeAsset,
	UploadcareLikePicker,
	UploadcareLikePickerOptions,
	UploadcareLikeProvider,
	UploadcareLikeTransformation,
	UploadcareLikeUploadInput,
	UploadcareLikeVariant,
} from './types.js';
