// SPDX-License-Identifier: MIT

import { PDF_EXPORT_MIME_TYPE, type PdfExportClient, type PdfExportRequest, type PdfExportResult } from './types.js';

export class HttpPdfExportClient implements PdfExportClient {
	constructor(private readonly _endpoint: string) {}

	async exportPdf(request: PdfExportRequest): Promise<PdfExportResult> {
		const response = await fetch(this._endpoint, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(request),
		});
		if (!response.ok) throw new Error(`PDF export failed with HTTP ${response.status}`);
		const blob = await response.blob();
		return {
			blob: blob.type === PDF_EXPORT_MIME_TYPE ? blob : blob.slice(0, blob.size, PDF_EXPORT_MIME_TYPE),
			filename:
				filenameFromDisposition(response.headers.get('content-disposition')) ??
				normalizeFilename(request.filename ?? request.title ?? 'document'),
			mimeType: PDF_EXPORT_MIME_TYPE,
		};
	}
}

export function filenameFromDisposition(value: string | null): string | null {
	if (!value) return null;
	const utf8 = /filename\*=UTF-8''([^;]+)/iu.exec(value);
	if (utf8?.[1]) return normalizeFilename(decodeDispositionValue(utf8[1]));
	const ascii = /filename="?([^";]+)"?/iu.exec(value);
	return ascii?.[1] ? normalizeFilename(ascii[1]) : null;
}

export function normalizeFilename(value: string): string {
	const safe = value
		.replace(/[\u0000-\u001f\u007f]/gu, '')
		.replace(/\.pdf$/iu, '')
		.replace(/[^A-Za-z0-9._ -]+/gu, '-')
		.replace(/\s+/gu, ' ')
		.trim()
		.slice(0, 120);
	return `${safe || 'document'}.pdf`;
}

function decodeDispositionValue(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}
