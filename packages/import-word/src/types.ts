// SPDX-License-Identifier: MIT

export const WORD_IMPORT_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const HTML_IMPORT_MIME_TYPE = 'text/html';

export type WordImportSource = Blob | ArrayBuffer | ArrayBufferView;

export interface WordImportOptions {
	readonly styleMap?: readonly string[];
	readonly includeDefaultStyleMap?: boolean;
	readonly includeEmbeddedStyleMap?: boolean;
	readonly ignoreEmptyParagraphs?: boolean;
}

export interface WordImportRequest extends WordImportOptions {
	readonly file: WordImportSource;
	readonly filename?: string;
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

export interface WordImportClient {
	importWord(request: WordImportRequest): Promise<WordImportResult>;
}

export interface ImportWordConfig extends WordImportOptions {
	readonly endpoint?: string;
	readonly client?: WordImportClient;
	readonly apply?: boolean;
}
