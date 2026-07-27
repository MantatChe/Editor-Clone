// SPDX-License-Identifier: MIT

export { default as Math } from './math.js';
export { default as MathEditing } from './mathediting.js';
export { default as MathUI } from './mathui.js';
export { default as MathCommand, type MathCommandExecuteOptions, type MathCommandValue } from './mathcommand.js';
export { default as MathDialogView, type MathDialogExecuteValue } from './mathdialogview.js';
export {
	readMathEditorConfig,
	type MathEditorConfig,
	type NormalizedMathEditorConfig,
} from './mathconfig.js';
export {
	MATH_BLOCK_MODEL,
	MATH_BLOCK_VIEW,
	MATH_COMMAND,
	MATH_DISPLAY_BLOCK,
	MATH_DISPLAY_INLINE,
	MATH_INLINE_MODEL,
	MATH_INLINE_VIEW,
	MATH_SOURCE_ATTRIBUTE,
	MATH_SOURCE_DATA_ATTRIBUTE,
	MATH_VIEW_ATTRIBUTE,
} from './constants.js';
export {
	escapeHtml,
	mathDisplayToModel,
	mathModelToDisplay,
	normalizeMathDisplay,
	normalizeMathSource,
	renderMathPreview,
	type MathDisplayMode,
	type MathRenderOptions,
	type MathRenderResult,
} from './mathutils.js';
