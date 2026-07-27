// SPDX-License-Identifier: MIT

export { inlineStyles } from './inlinestyles.js';
export { normalizeInlineStylesOptions, type InlineStylesConfigInput } from './normalize.js';
export { parseCssRules, parseStyleAttribute } from './cssparser.js';
export { calculateSelectorSpecificity, compareSpecificity, INLINE_STYLE_SPECIFICITY } from './specificity.js';
export type {
	InlineStylesOptions,
	InlineStyleSheet,
	InlineStyleSheetInput,
	ParsedInlineStyleDeclaration,
	ParsedInlineStyleRule,
} from './types.js';
