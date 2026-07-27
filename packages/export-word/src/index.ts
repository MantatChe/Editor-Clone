// SPDX-License-Identifier: MIT

export { default as ExportWord, readExportWordConfig } from './exportwordplugin.js';
export { default as ExportWordCommand, downloadBlob, type ExportWordCommandOptions } from './exportwordcommand.js';
export { HttpWordExportClient, filenameFromDisposition, normalizeFilename } from './exportwordclient.js';
export { normalizeWordTableBorders } from './tableborders.js';
export {
	inlineStyles,
	normalizeInlineStylesOptions,
	parseCssRules,
	parseStyleAttribute,
} from './inline-styles/index.js';
export {
	WORD_EXPORT_MIME_TYPE,
	type ExportWordConfig,
	type WordExportClient,
	type WordExportRequest,
	type WordExportResult,
} from './types.js';
export type {
	InlineStylesConfigInput,
	InlineStylesOptions,
	InlineStyleSheet,
	InlineStyleSheetInput,
	ParsedInlineStyleDeclaration,
	ParsedInlineStyleRule,
} from './inline-styles/index.js';
