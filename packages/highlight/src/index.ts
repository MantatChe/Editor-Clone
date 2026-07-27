// SPDX-License-Identifier: MIT

export { default as Highlight } from './highlight.js';
export { default as HighlightEditing, HIGHLIGHT_ATTR_PRIORITY } from './highlightediting.js';
export { default as HighlightUI } from './highlightui.js';
export {
	DEFAULT_HIGHLIGHT_OPTIONS,
	HIGHLIGHT,
	applyHighlightToChildren,
	classList,
	findHighlightAncestor,
	findHighlightByClass,
	findHighlightByStyle,
	findHighlightDefinition,
	highlightElementName,
	highlightStyle,
	modelToDropdownOptions,
	normalizeHighlightValue,
	readHighlightOptions,
	unwrapHighlightAttribute,
	wrapHighlightAttribute,
	type HighlightKind,
	type HighlightOptionDefinition,
} from './highlightutils.js';
