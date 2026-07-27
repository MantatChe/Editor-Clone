// SPDX-License-Identifier: MIT

export const PDF_EXPORT_MIME_TYPE = 'application/pdf';

export type PdfPageSizeName = 'A4' | 'LETTER' | 'LEGAL';
export type PdfPageSize = PdfPageSizeName | readonly [number, number];

export interface PdfMargins {
	readonly top?: number;
	readonly right?: number;
	readonly bottom?: number;
	readonly left?: number;
}

export interface PdfExportRequest {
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
	readonly blob: Blob;
	readonly filename: string;
	readonly mimeType: typeof PDF_EXPORT_MIME_TYPE;
}

export interface PdfExportClient {
	exportPdf(request: PdfExportRequest): Promise<PdfExportResult>;
}

export interface ExportPdfConfig {
	readonly endpoint?: string;
	readonly client?: PdfExportClient;
	readonly filename?: string;
	readonly title?: string;
	readonly creator?: string;
	readonly pageSize?: PdfPageSize;
	readonly margins?: number | PdfMargins;
	readonly header?: string;
	readonly footer?: string;
	readonly download?: boolean;
}
