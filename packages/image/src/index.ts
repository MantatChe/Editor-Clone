// SPDX-License-Identifier: MIT

export { default as Image } from './image.js';
export { default as ImageEditing } from './imageediting.js';
export type { ImagePasteConfig } from './imageediting.js';
export {
	default as ImageAuthenticatedLoader,
	isAuthenticatedImageLoadingConfigured,
	type ImageLoadConfig,
	type ImageLoadHeaders,
	type ImageLoadRetryConfig,
} from './imageauthenticatedloader.js';
export { default as ImageUI } from './imageui.js';
export { default as ImageAlt } from './alt/imagealt.js';
export { default as ImageLink } from './link/imagelink.js';
export { default as ImageLinkEditing } from './link/imagelinkediting.js';
export { default as ImageLinkUI } from './link/imagelinkui.js';
export { default as ImageOptimizer } from './optimizer/imageoptimizer.js';
export { default as ImageOptimizerEditing } from './optimizer/imageoptimizerediting.js';
export { default as ImageOptimizerUI } from './optimizer/imageoptimizerui.js';
export { ImageOptimizerManager } from './optimizer/imageoptimizermanager.js';
export {
	default as OptimizeImageCommand,
	type OptimizeImageExecuteOptions,
} from './optimizer/imageoptimizercommand.js';
export {
	default as ImageOptimizerDialogView,
	type ImageOptimizerDialogExecuteValue,
} from './optimizer/imageoptimizerdialogview.js';
export type {
	ImageOptimizer as ImageOptimizerHooks,
	ImageOptimizerAction,
	ImageOptimizerContext,
	ImageOptimizerFactory,
	ImageOptimizerResult,
} from './optimizer/imageoptimizertypes.js';
export { default as LinkImageCommand, type LinkImageExecuteOptions } from './link/imagelinkcommand.js';
export { default as ImageLinkDialogView, type ImageLinkDialogExecuteValue } from './link/imagelinkdialogview.js';
export {
	findSelectedBlockImage as findSelectedBlockImageForLink,
	findBlockImageImg,
	findLinkElementInFigure,
} from './link/imagelinkutils.js';
export { readImageLinkHrefFromFigure } from './link/imagelinkread.js';
export { default as ImageAltEditing } from './alt/imagealtediting.js';
export { default as ImageAltUI } from './alt/imagealtui.js';
export {
	default as ImageAltTextCommand,
	type ImageAltTextExecuteOptions,
	type ImageAltTextCommandValue,
} from './alt/imagealttextcommand.js';
export { default as ImageAltDialogView, type ImageAltDialogExecuteValue } from './alt/imagealtdialogview.js';
export {
	default as ImageInsertUrlDialogView,
	type ImageInsertUrlDialogExecuteValue,
} from './insertviaurl/imageinserturldialogview.js';
export { IMAGE_MISSING_ALT_ATTR, isImageWidgetWithMissingAlt } from './alt/imagealtediting.js';
export { readImageAltConfig, DEFAULT_IMAGE_ALT_CONFIG, type ImageAltConfig } from './alt/imagealtconfig.js';
export { findSelectedImage, isImageModelElement, isMissingAltText, readImageAltValue } from './alt/imagealtutils.js';
export {
	ImageInsertCommand,
	InsertImageCommand,
	type ImageInsertOptions,
	type InsertImageOptions,
} from './insertimagecommand.js';
export {
	default as ReplaceImageSourceCommand,
	type ReplaceImageSourceOptions,
} from './replaceimagesourcecommand.js';
export {
	ImageUploadManager,
	UploadImageCommand,
	AbortImageUploadCommand,
	findImageByUploadId,
	readFileAsDataUrl,
	type ImageUploadAdapter,
	type ImageUploadAdapterFactory,
	type ImageUploadConfirmationContext,
	type ImageUploadConfirmationDecision,
	type ImageUploadConfirmationEvent,
	type ImageUploadConfirmationProvider,
	type ImageUploadContext,
	type ImageUploadProgress,
	type ImageUploadResult,
	type UploadImageOptions,
} from './imageupload.js';
export {
	IMAGE_BLOCK,
	IMAGE_INLINE,
	IMAGE_SRC,
	IMAGE_ALT,
	IMAGE_SRCSET,
	IMAGE_SIZES,
	IMAGE_LOADING,
	IMAGE_LONGDESC,
	IMAGE_WIDTH_ATTRIBUTE,
	IMAGE_HEIGHT_ATTRIBUTE,
	IMAGE_UPLOAD_ID,
	IMAGE_UPLOAD_STATUS,
	IMAGE_UPLOAD_PROGRESS,
	IMAGE_UPLOAD_ERROR,
	IMAGE_LINK_ATTRIBUTES,
	IMAGE_SOURCE_ATTRIBUTES,
	IMAGE_SIZE_ATTRIBUTES,
	IMAGE_UPLOAD_ATTRIBUTES,
	IMAGE_ATTRIBUTES,
	type ImageModelName,
	type ImageUploadStatus,
} from './constants.js';
export {
	normalizeImageSource,
	normalizeImageSourceWithPolicy,
	normalizeImageSrcset,
	normalizeImageSizes,
	normalizeImageLoading,
	normalizeImageLongdesc,
	normalizeImageDimensionAttribute,
	isSupportedBase64ImageSource,
} from './imageutils.js';
export {
	isImageSourceAllowedByPolicy,
	readImageSourcePolicy,
	type ImageSourceMatcher,
	type ImageSourcePolicy,
} from './imagesourcepolicy.js';
export { readImageSourceAttributes } from './imageconversion.js';
