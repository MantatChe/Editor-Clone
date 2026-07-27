// SPDX-License-Identifier: MIT

export { default as SimpleUploadAdapter } from './simpleuploadadapterplugin.js';
export {
	SimpleImageUploadAdapter,
	assertAllowedImage,
	normalizeSimpleUploadResponse,
	type SimpleUploadResult,
	type SimpleUploadUrls,
} from './simpleuploadadapter.js';
export {
	DEFAULT_SIMPLE_UPLOAD_FIELD_NAME,
	DEFAULT_SIMPLE_UPLOAD_MAX_BYTES,
	DEFAULT_SIMPLE_UPLOAD_MIME_TYPES,
	readSimpleUploadAdapterConfig,
	type NormalizedSimpleUploadAdapterConfig,
	type SimpleUploadAdapterConfig,
} from './simpleuploadadapterconfig.js';
export { createSimpleUploadAdapterFactory, isSimpleUploadAdapterFactory } from './simpleuploadadapterfactory.js';
