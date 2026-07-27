// SPDX-License-Identifier: MIT

export const WORD_IMPORT_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const HTML_IMPORT_MIME_TYPE = 'text/html';

export interface WordImportOptions {
	readonly styleMap?: readonly string[];
	readonly includeDefaultStyleMap?: boolean;
	readonly includeEmbeddedStyleMap?: boolean;
	readonly ignoreEmptyParagraphs?: boolean;
}

export interface WordImportInput {
	readonly bytes: Uint8Array;
	readonly filename?: string;
	readonly options?: WordImportOptions;
}

export interface WordImportMessage {
	readonly type: string;
	readonly message: string;
}

export interface WordImportResult {
	readonly html: string;
	readonly filename?: string;
	readonly mimeType: typeof HTML_IMPORT_MIME_TYPE;
	readonly messages: readonly WordImportMessage[];
}

export interface WordImportControllerLike {
	importDocx(input: WordImportInput): Promise<WordImportResult>;
}
