// SPDX-License-Identifier: MIT

export const IMAGE_BLOCK = 'image';
export const IMAGE_INLINE = 'imageInline';
export const IMAGE_SRC = 'src';
export const IMAGE_ALT = 'alt';
export const IMAGE_SRCSET = 'srcset';
export const IMAGE_SIZES = 'sizes';
export const IMAGE_LOADING = 'loading';
export const IMAGE_LONGDESC = 'longdesc';
export const IMAGE_WIDTH_ATTRIBUTE = 'widthAttribute';
export const IMAGE_HEIGHT_ATTRIBUTE = 'heightAttribute';
export const IMAGE_UPLOAD_ID = 'uploadId';
export const IMAGE_UPLOAD_STATUS = 'uploadStatus';
export const IMAGE_UPLOAD_PROGRESS = 'uploadProgress';
export const IMAGE_UPLOAD_ERROR = 'uploadError';
export const IMAGE_LINK_ATTRIBUTES = 'imageLinkAttributes';
export const IMAGE_UPLOAD_ATTRIBUTES = [
	IMAGE_UPLOAD_ID,
	IMAGE_UPLOAD_STATUS,
	IMAGE_UPLOAD_PROGRESS,
	IMAGE_UPLOAD_ERROR,
] as const;
export const IMAGE_SIZE_ATTRIBUTES = [IMAGE_WIDTH_ATTRIBUTE, IMAGE_HEIGHT_ATTRIBUTE] as const;
export const IMAGE_SOURCE_ATTRIBUTES = [
	IMAGE_SRC,
	IMAGE_ALT,
	IMAGE_SRCSET,
	IMAGE_SIZES,
	IMAGE_LOADING,
	IMAGE_LONGDESC,
	...IMAGE_SIZE_ATTRIBUTES,
] as const;
export const IMAGE_ATTRIBUTES = [...IMAGE_SOURCE_ATTRIBUTES, ...IMAGE_UPLOAD_ATTRIBUTES] as const;

export type ImageModelName = typeof IMAGE_BLOCK | typeof IMAGE_INLINE;
export type ImageUploadStatus = 'uploading' | 'complete' | 'error' | 'aborted';
