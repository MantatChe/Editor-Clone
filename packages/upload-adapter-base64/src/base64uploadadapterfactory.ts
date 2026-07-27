// SPDX-License-Identifier: MIT

import { type ImageUploadAdapterFactory, type ImageUploadContext } from '@editor-clone/image';
import { Base64ImageUploadAdapter } from './base64uploadadapter.js';
import { readBase64UploadAdapterConfig, type Base64UploadAdapterConfig } from './base64uploadadapterconfig.js';

const BASE64_FACTORY_MARK = Symbol.for('@editor-clone/upload-adapter-base64.factory');

type MarkedBase64Factory = ImageUploadAdapterFactory & { readonly [BASE64_FACTORY_MARK]: true };

export function createBase64UploadAdapterFactory(config: Base64UploadAdapterConfig = {}): ImageUploadAdapterFactory {
	const normalized = readBase64UploadAdapterConfig(config);
	const factory = ((context: ImageUploadContext) =>
		new Base64ImageUploadAdapter(context, normalized)) as unknown as MarkedBase64Factory;
	Object.defineProperty(factory, BASE64_FACTORY_MARK, { value: true });
	return factory;
}

export function isBase64UploadAdapterFactory(value: unknown): value is ImageUploadAdapterFactory {
	return typeof value === 'function' && (value as Partial<MarkedBase64Factory>)[BASE64_FACTORY_MARK] === true;
}
