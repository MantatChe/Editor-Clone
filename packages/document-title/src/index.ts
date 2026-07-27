// SPDX-License-Identifier: MIT

export { DOCUMENT_TITLE_COMMAND, DOCUMENT_TITLE_COMPONENT } from './constants.js';
export { default as DocumentTitle } from './documenttitle.js';
export { default as DocumentTitleEditing, type DocumentTitleConfig } from './documenttitleediting.js';
export { default as DocumentTitleUI } from './documenttitleui.js';
export { default as DocumentTitleInputView } from './documenttitleinputview.js';
export {
	default as DocumentTitleDataProcessor,
	type DocumentTitleDataProcessorOptions,
} from './documenttitledataprocessor.js';
export { default as DocumentTitleCommand, type DocumentTitleCommandOptions } from './documenttitlecommand.js';
export {
	applyDocumentTitleToHtml,
	extractDocumentTitleFromHtml,
	inferDocumentTitleFromFirstHeading,
	isFullPageTitleData,
	normalizeDocumentTitle,
} from './documenttitleutils.js';
