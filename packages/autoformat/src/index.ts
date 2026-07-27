// SPDX-License-Identifier: MIT

export { default as Autoformat } from './autoformat.js';
export { default as AutoformatEditing } from './autoformatediting.js';
export { readAutoformatConfig, headingModelForMarkdownLevel } from './autoformatconfig.js';
export type { AutoformatConfig, AutoformatFormatConfig, ResolvedAutoformatConfig } from './autoformatconfig.js';
export {
	matchInlineBold,
	matchInlineItalic,
	matchInlineCode,
	matchInlineCodeAcrossCaret,
	matchBlockHeading,
	matchBlockCodeFence,
	matchBlockHorizontalLine,
	matchBlockBlockQuote,
	matchBlockTodoList,
} from './matchers.js';
export type { InlineAutoformatMatch, BlockAutoformatMatch } from './matchers.js';
