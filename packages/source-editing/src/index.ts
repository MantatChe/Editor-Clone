// SPDX-License-Identifier: MIT

export { default as SourceEditing } from './sourceediting.js';
export { default as SourceEditingEditing } from './sourceeditingediting.js';
export { default as SourceEditingUI } from './sourceeditingui.js';
export { default as SourceEditingCommand } from './sourceeditingcommand.js';
export { default as SourceEditingController } from './sourceeditingcontroller.js';
export { default as SourceTextareaView } from './sourcetextareaview.js';
export { SOURCE_EDITING_COMMAND, SOURCE_EDITING_MONOSPACE_FONT_STACK } from './constants.js';
export {
	assertSourceEditingConfigCompatible,
	getSourceEditingCustomVoidElements,
	getSourceEditingLabel,
	getSourceEditingPreserveInvalidHtml,
	getSourceEditingStartupMode,
	getSourceEditingWithText,
	isEnhancedSourceEditingEnabled,
	isSourceEditingEnabled,
} from './config.js';
export type { SourceEditingStartupMode } from './config.js';
export { resolveClassicEditableHost } from './classiceditablehost.js';
export type { ClassicEditableHost } from './classiceditablehost.js';
export { default as EnhancedSourceEditing } from './enhanced/enhancedsourceediting.js';
export { default as EnhancedSourceEditingEditing } from './enhanced/enhancedsourceeditingediting.js';
export { default as EnhancedSourceEditingUI } from './enhanced/enhancedsourceeditingui.js';
export { default as EnhancedSourceEditingCommand } from './enhanced/enhancedsourceeditingcommand.js';
export { default as EnhancedSourceEditingController } from './enhanced/enhancedsourceeditingcontroller.js';
export { default as EnhancedSourceEditingModalView } from './enhanced/enhancedsourceeditingmodalview.js';
export { ENHANCED_SOURCE_EDITING_COMMAND } from './enhanced/constants.js';
export { validateHtmlSource } from './enhanced/validatehtmlsource.js';
export type { HtmlSourceValidationResult } from './enhanced/validatehtmlsource.js';
