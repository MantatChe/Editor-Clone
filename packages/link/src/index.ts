// SPDX-License-Identifier: MIT

export { default as Link } from './link.js';
export { default as LinkEditing } from './linkediting.js';
export { default as LinkUI, collectBookmarkIds } from './linkui.js';
export { default as AutoLink } from './autolink/autolink.js';
export { default as LinkCommand, type LinkCommandExecuteOptions, type LinkCommandValue } from './linkcommand.js';
export { default as UnlinkCommand } from './unlinkcommand.js';
export {
	default as LinkDialogView,
	type LinkDialogExecuteValue,
	type LinkDialogOptions,
	type LinkDocumentUploadContext,
	type LinkDocumentUploadOptions,
	type LinkDocumentUploadResult,
	type LinkListItem,
	type LinkListSource,
	type LinkQueryParametersFieldConfig,
} from './linkdialogview.js';
export {
	DEFAULT_LINK_AUTOMATIC_DECORATOR_ID,
	DEFAULT_LINK_MANUAL_DECORATOR_ID,
	LINK_ATTR_PRIORITY,
	LINK_DECORATOR_PREFIX,
	LINK_HREF,
	LINK_HTML_ATTRIBUTES,
	LINK_TARGET,
} from './constants.js';
export {
	DEFAULT_LINK_DECORATORS,
	computeLinkRuntimeAttributes,
	manualDecoratorAttribute,
	manualDecoratorIdFromAttribute,
	readLinkDecorators,
	selectedManualDecoratorsFromAttributes,
	type LinkDecoratorDefinition,
	type LinkDecoratorRuntimeAttributes,
	type LinkDecoratorSet,
	type NormalizedLinkAutomaticDecorator,
	type NormalizedLinkManualDecorator,
} from './decorators/linkdecoratorconfig.js';
export {
	collectTextBeforePosition,
	commonLinkHref,
	findAutolinkTokenBeforeSpace,
	getNonCodeTextRanges,
	getTextRangeEntries,
	isCodeText,
	isCollapsedSelectionInCode,
	normalizeAllowedLinkProtocols,
	normalizeHashHref,
	normalizeLinkHref,
	toRelativeLinkHref,
	selectionHasNonCodeText,
	textAtCollapsedPosition,
	type LinkTextMatch,
	type TextRangeEntry,
} from './linkutils.js';
