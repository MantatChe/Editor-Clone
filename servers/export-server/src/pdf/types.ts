// SPDX-License-Identifier: MIT

export const PDF_MIME_TYPE = 'application/pdf';

export type PdfPageSizeName = 'A4' | 'LETTER' | 'LEGAL';
export type PdfPageSize = PdfPageSizeName | readonly [number, number];

export interface PdfMargins {
	readonly top?: number;
	readonly right?: number;
	readonly bottom?: number;
	readonly left?: number;
}

export interface PdfExportInput {
	readonly html: string;
	readonly title?: string;
	readonly creator?: string;
	readonly filename?: string;
	readonly pageSize?: PdfPageSize;
	readonly margins?: number | PdfMargins;
	readonly header?: string;
	readonly footer?: string;
}

export interface PdfExportResult {
	readonly bytes: Uint8Array;
	readonly filename: string;
	readonly mimeType: typeof PDF_MIME_TYPE;
}

export interface PdfExportControllerLike {
	exportPdf(input: PdfExportInput): Promise<PdfExportResult>;
}
