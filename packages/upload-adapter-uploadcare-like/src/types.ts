// SPDX-License-Identifier: MIT

import type { ImageUploadProgress } from '@editor-clone/image';

export interface UploadcareLikeTransformation {
	readonly name?: string;
	readonly width?: number;
	readonly height?: number;
	readonly format?: string;
	readonly quality?: number;
	readonly fit?: string;
}

export interface UploadcareLikeVariant {
	readonly name?: string;
	readonly url: string;
	readonly width?: number;
	readonly height?: number;
	readonly mimeType?: string;
	readonly size?: number;
}

export interface UploadcareLikeAsset {
	readonly id: string;
	readonly url: string;
	readonly name?: string;
	readonly mimeType?: string;
	readonly size?: number;
	readonly width?: number;
	readonly height?: number;
	readonly alt?: string;
	readonly cdnBaseUrl?: string;
	readonly variants?: readonly UploadcareLikeVariant[];
}

export interface UploadcareLikeUploadInput {
	readonly file: File;
	readonly publicKey?: string;
	readonly signal: AbortSignal;
	update(progress: ImageUploadProgress): void;
}

export interface UploadcareLikePickerOptions {
	readonly publicKey?: string;
	readonly signal: AbortSignal;
}

export interface UploadcareLikeProvider {
	uploadFile(input: UploadcareLikeUploadInput): Promise<UploadcareLikeAsset>;
	openPicker?(options: UploadcareLikePickerOptions): Promise<UploadcareLikeAsset | File | null>;
	buildCdnUrl?(asset: UploadcareLikeAsset, transformation?: UploadcareLikeTransformation): string | null;
}

export type UploadcareLikePicker = (
	options: UploadcareLikePickerOptions,
) => Promise<UploadcareLikeAsset | File | null> | UploadcareLikeAsset | File | null;
