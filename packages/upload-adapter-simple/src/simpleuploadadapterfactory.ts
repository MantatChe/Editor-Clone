// SPDX-License-Identifier: MIT

import { type ImageUploadAdapterFactory, type ImageUploadContext } from '@editor-clone/image';
import { SimpleImageUploadAdapter } from './simpleuploadadapter.js';
import { readSimpleUploadAdapterConfig, type SimpleUploadAdapterConfig } from './simpleuploadadapterconfig.js';

const SIMPLE_FACTORY_MARK = Symbol.for('@editor-clone/upload-adapter-simple.factory');

type MarkedSimpleFactory = ImageUploadAdapterFactory & { readonly [SIMPLE_FACTORY_MARK]: true };

export function createSimpleUploadAdapterFactory(config: SimpleUploadAdapterConfig): ImageUploadAdapterFactory {
	const normalized = readSimpleUploadAdapterConfig(config);
	const factory = ((context: ImageUploadContext) =>
		new SimpleImageUploadAdapter(context, normalized)) as unknown as MarkedSimpleFactory;
	Object.defineProperty(factory, SIMPLE_FACTORY_MARK, { value: true });
	return factory;
}

export function isSimpleUploadAdapterFactory(value: unknown): value is ImageUploadAdapterFactory {
	return typeof value === 'function' && (value as Partial<MarkedSimpleFactory>)[SIMPLE_FACTORY_MARK] === true;
}
