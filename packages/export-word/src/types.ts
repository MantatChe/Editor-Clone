// SPDX-License-Identifier: MIT

import type { InlineStylesConfigInput } from './inline-styles/index.js';

export const WORD_EXPORT_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface WordExportRequest {
	readonly html: string;
	readonly title?: string;
	readonly creator?: string;
	readonly filename?: string;
}

export interface WordExportResult {
	readonly blob: Blob;
	readonly filename: string;
	readonly mimeType: typeof WORD_EXPORT_MIME_TYPE;
}

export interface WordExportClient {
	exportWord(request: WordExportRequest): Promise<WordExportResult>;
}

export interface ExportWordConfig {
	readonly endpoint?: string;
	readonly client?: WordExportClient;
	readonly filename?: string;
	readonly title?: string;
	readonly creator?: string;
	readonly download?: boolean;
	readonly inlineStyles?: InlineStylesConfigInput;
}
