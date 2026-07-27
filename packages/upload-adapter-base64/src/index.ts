// SPDX-License-Identifier: MIT

export { default as Base64UploadAdapter } from './base64uploadadapterplugin.js';
export { Base64ImageUploadAdapter, assertAllowedImage } from './base64uploadadapter.js';
export {
	DEFAULT_BASE64_UPLOAD_MAX_BYTES,
	DEFAULT_BASE64_UPLOAD_MIME_TYPES,
	readBase64UploadAdapterConfig,
	type Base64UploadAdapterConfig,
	type NormalizedBase64UploadAdapterConfig,
} from './base64uploadadapterconfig.js';
export { createBase64UploadAdapterFactory, isBase64UploadAdapterFactory } from './base64uploadadapterfactory.js';
