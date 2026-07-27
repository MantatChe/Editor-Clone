// SPDX-License-Identifier: MIT

export const EMOJI_COMMAND = 'emoji';

export const DEFAULT_EMOJI_RESULT_LIMIT = 24;

export const EMOJI_IMAGE_MODEL = 'emojiImage';

export const EMOJI_IMAGE_ID = 'emojiImageId';
export const EMOJI_IMAGE_SRC = 'emojiImageSrc';
export const EMOJI_IMAGE_ALT = 'emojiImageAlt';
export const EMOJI_IMAGE_WIDTH = 'emojiImageWidth';
export const EMOJI_IMAGE_HEIGHT = 'emojiImageHeight';
export const EMOJI_IMAGE_CLASS = 'editor-custom-emoji';

export const EMOJI_IMAGE_ATTRIBUTES = [
	EMOJI_IMAGE_ID,
	EMOJI_IMAGE_SRC,
	EMOJI_IMAGE_ALT,
	EMOJI_IMAGE_WIDTH,
	EMOJI_IMAGE_HEIGHT,
] as const;
