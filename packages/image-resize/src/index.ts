// SPDX-License-Identifier: MIT

export { default as ImageResize } from './imageresize.js';
export { default as ImageResizeEditing } from './imageresizeediting.js';
export { default as ResizeImageCommand, type ResizeImageOptions } from './imageresizecommand.js';
export {
	IMAGE_HEIGHT,
	IMAGE_WIDTH,
	IMAGE_RESIZE_HANDLE_ATTR,
	IMAGE_RESIZE_HANDLE_CLASS,
	RESIZE_CORNERS,
	type ResizeCorner,
} from './constants.js';
export { readImageResizeConfig, type ImageResizeConfig } from './imageresizeconfig.js';
export { normalizeImageHeight, normalizeImageWidth } from './imageresizestyle.js';
export {
	findSelectedImage,
	isImageModelElement,
	getEditableElement,
	findImageWidgetDom,
	findImageDomForModel,
	measureContainerWidth,
	measureImageWidthPx,
	countViewResizeHandles,
	type EditableElementHost,
	type ImageResizeEditorHost,
} from './imageresizeutils.js';
