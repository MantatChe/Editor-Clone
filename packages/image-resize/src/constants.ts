// SPDX-License-Identifier: MIT

export const IMAGE_WIDTH = 'width';
export const IMAGE_HEIGHT = 'height';
export const IMAGE_RESIZE_HANDLE_ATTR = 'data-editor-clone-image-resize-handle';
export const IMAGE_RESIZE_HANDLE_CLASS = 'editor-image-resize-handle';

export type ResizeCorner = 'nw' | 'ne' | 'se' | 'sw';

export const RESIZE_CORNERS: readonly ResizeCorner[] = ['nw', 'ne', 'se', 'sw'];
