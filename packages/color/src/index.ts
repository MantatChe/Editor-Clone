// SPDX-License-Identifier: MIT

export { default as Color } from './color.js';
export { default as ColorEditing } from './colorediting.js';
export { default as ColorUI } from './colorui.js';
export { default as FontColor } from './fontcolor.js';
export { default as FontColorEditing } from './fontcolorediting.js';
export { default as FontColorUI } from './fontcolorui.js';
export { default as FontBackgroundColor } from './fontbackgroundcolor.js';
export { default as FontBackgroundColorEditing } from './fontbackgroundcolorediting.js';
export { default as FontBackgroundColorUI } from './fontbackgroundcolorui.js';
export { default as ColorCommand, type ColorCommandExecuteOptions } from './colorcommand.js';
export { default as ColorDropdownView, type ColorDropdownViewOptions } from './colordropdownview.js';
export {
	DEFAULT_FONT_COLOR_OPTIONS,
	DEFAULT_BACKGROUND_COLOR_OPTIONS,
	readColorDropdownOptions,
	readColorPickerFormat,
	type ColorDropdownOption,
} from './coloroptions.js';
export { FONT_COLOR_ATTR_PRIORITY } from './fontcolorediting.js';
export { FONT_BACKGROUND_COLOR_ATTR_PRIORITY } from './fontbackgroundcolorediting.js';
export {
	FONT_COLOR,
	FONT_BACKGROUND_COLOR,
	applyAttributesToChildren,
	applyInlineStyleAttributesToChildren,
	commonAttributeValueOnNonCodeText,
	getNonCodeTextRanges,
	normalizeCssColor,
	normalizeCssColorForFormat,
	parseStyleDeclaration,
	replaceStyleProperty,
	serializeStyleDeclaration,
	styleHasProperty,
	textAtCollapsedPosition,
	unwrapStyleAttribute,
	wrapStyleAttribute,
	type ColorAttributeKey,
	type StringAttributeKey,
	type StringAttributeNormalizer,
} from './colorutils.js';
