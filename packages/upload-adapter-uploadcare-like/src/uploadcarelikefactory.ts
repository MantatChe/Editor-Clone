// SPDX-License-Identifier: MIT

import { type ImageUploadAdapterFactory, type ImageUploadContext } from '@editor-clone/image';
import { HttpUploadcareLikeProvider } from './httpuploadcarelikeprovider.js';
import { UploadcareLikeImageUploadAdapter } from './uploadcarelikeadapter.js';
import { readUploadcareLikeAdapterConfig, type UploadcareLikeAdapterConfig } from './uploadcarelikeconfig.js';
import type { UploadcareLikeProvider } from './types.js';

const UPLOADCARE_LIKE_FACTORY_MARK = Symbol.for('@editor-clone/upload-adapter-uploadcare-like.factory');

type MarkedUploadcareLikeFactory = ImageUploadAdapterFactory & { readonly [UPLOADCARE_LIKE_FACTORY_MARK]: true };

export function createUploadcareLikeAdapterFactory(config: UploadcareLikeAdapterConfig): ImageUploadAdapterFactory {
	const normalized = readUploadcareLikeAdapterConfig(config);
	const provider = createUploadcareLikeProvider(config);
	const factory = ((context: ImageUploadContext) =>
		new UploadcareLikeImageUploadAdapter(context, normalized, provider)) as unknown as MarkedUploadcareLikeFactory;
	Object.defineProperty(factory, UPLOADCARE_LIKE_FACTORY_MARK, { value: true });
	return factory;
}

export function createUploadcareLikeProvider(config: UploadcareLikeAdapterConfig): UploadcareLikeProvider {
	const normalized = readUploadcareLikeAdapterConfig(config);
	if (normalized.provider) return normalized.provider;
	if (!normalized.apiBaseUrl) throw new Error('UploadcareLikeAdapter requires uploadcareLikeAdapter.apiBaseUrl');
	return new HttpUploadcareLikeProvider(normalized);
}

export function isUploadcareLikeAdapterFactory(value: unknown): value is ImageUploadAdapterFactory {
	return (
		typeof value === 'function' &&
		(value as Partial<MarkedUploadcareLikeFactory>)[UPLOADCARE_LIKE_FACTORY_MARK] === true
	);
}
