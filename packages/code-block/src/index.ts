// SPDX-License-Identifier: MIT

export { default as CodeBlock } from './codeblock.js';
export { default as CodeBlockEditing } from './codeblockediting.js';
export { default as CodeBlockUI } from './codeblockui.js';
export { default as CodeBlockCommand, type CodeBlockCommandExecuteOptions } from './codeblockcommand.js';
export {
	default as CodeBlockMetadataCommand,
	type CodeBlockMetadataCommandExecuteOptions,
	type CodeBlockMetadataCommandValue,
} from './codeblockmetadatacommand.js';
export { default as CodeBlockDropdownView } from './codeblockdropdownview.js';
export {
	DEFAULT_CODE_BLOCK_LANGUAGES,
	normalizeCodeBlockLanguage,
	readCodeBlockLanguages,
	readLanguageFromClass,
	type CodeBlockLanguageOption,
} from './codeblockconfig.js';
export {
	DEFAULT_CODE_BLOCK_METADATA_CONFIG,
	readCodeBlockMetadataOptions,
	type CodeBlockCopyButtonConfig,
	type CodeBlockMetadataConfig,
	type CodeBlockMetadataOptions,
} from './metadata/codeblockmetadataoptions.js';
export {
	countCodeLines,
	formatCodeBlockCopyText,
	normalizeCodeBlockLineNumbers,
	normalizeCodeBlockTitle,
	type CodeBlockCopyFormattingOptions,
} from './metadata/codeblockmetadatautils.js';
export {
	CODE_BLOCK_DATA_LINE_NUMBERS_ATTRIBUTE,
	CODE_BLOCK_DATA_TITLE_ATTRIBUTE,
	CODE_BLOCK_INDENT,
	CODE_BLOCK_LINE_NUMBERS_ATTRIBUTE,
	CODE_BLOCK_METADATA_COMMAND,
	CODE_BLOCK_MODEL,
	CODE_BLOCK_TITLE_ATTRIBUTE,
	CODE_BLOCK_VIEW_CODE,
	CODE_BLOCK_VIEW_PRE,
	DEFAULT_CODE_BLOCK_LANGUAGE,
} from './constants.js';
export {
	tokenize,
	getSupportedLanguages,
	type HighlightToken,
	type HighlightTokenKind,
} from './highlightengine.js';
export {
	HIGHLIGHT_COLORS,
	HIGHLIGHT_TOKEN_KINDS,
	HIGHLIGHT_CLASS_MAP,
	getHighlightStyleSheet,
	installHighlightStyles,
} from './highlightstyles.js';
export {
	tokenizeCodeSyntax,
	type CodeSyntaxToken,
	type CodeSyntaxTokenKind,
	CODE_SYNTAX_TOKEN_KINDS,
	CODE_SYNTAX_TOKEN_COLORS,
} from './syntax/tokens.js';
