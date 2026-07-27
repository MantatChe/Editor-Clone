// SPDX-License-Identifier: MIT

export const WORD_DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface WordExportInput {
	readonly html: string;
	readonly title?: string;
	readonly creator?: string;
	readonly filename?: string;
}

export interface WordExportResult {
	readonly bytes: Uint8Array;
	readonly filename: string;
	readonly mimeType: typeof WORD_DOCX_MIME_TYPE;
}

export interface WordExportControllerLike {
	exportDocx(input: WordExportInput): WordExportResult;
}
