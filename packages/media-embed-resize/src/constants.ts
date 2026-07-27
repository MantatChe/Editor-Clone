// SPDX-License-Identifier: MIT

export const MEDIA_EMBED_WIDTH = 'width';
export const MEDIA_EMBED_RESIZE_COMMAND = 'resizeMediaEmbed';
export const MEDIA_EMBED_RESIZE_HANDLE_ATTR = 'data-editor-clone-media-embed-resize-handle';
export const MEDIA_EMBED_RESIZE_HANDLE_CLASS = 'editor-media-embed-resize-handle';

export type MediaEmbedResizeCorner = 'nw' | 'ne' | 'se' | 'sw';

export const MEDIA_EMBED_RESIZE_CORNERS: readonly MediaEmbedResizeCorner[] = ['nw', 'ne', 'se', 'sw'];
