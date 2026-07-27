// SPDX-License-Identifier: MIT

import { createPdfDocument } from './pdfdocument.js';
import { PDF_MIME_TYPE, type PdfExportInput, type PdfExportResult } from './types.js';

export class PdfExportController {
	async exportPdf(input: PdfExportInput): Promise<PdfExportResult> {
		const html = normalizeHtml(input.html);
		const filename = normalizeFilename(input.filename ?? input.title ?? 'document');
		return {
			bytes: await createPdfDocument({ ...input, html }),
			filename: `${filename}.pdf`,
			mimeType: PDF_MIME_TYPE,
		};
	}
}

export function decodePdfExportBody(raw: unknown): PdfExportInput {
	if (!isRecord(raw)) throw new Error('PDF export request body must be a JSON object');
	return {
		html: normalizeHtml(raw.html),
		title: normalizeOptionalText(raw.title),
		creator: normalizeOptionalText(raw.creator),
		filename: normalizeOptionalText(raw.filename),
		pageSize: normalizePageSize(raw.pageSize),
		margins: normalizeMargins(raw.margins),
		header: normalizeOptionalText(raw.header),
		footer: normalizeOptionalText(raw.footer),
	};
}

function normalizeHtml(value: unknown): string {
	if (typeof value !== 'string' || !value.trim()) throw new Error('PDF export requires a non-empty html string');
	if (value.length > 5_000_000) throw new Error('PDF export html is too large');
	return value;
}

function normalizeOptionalText(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined;
	const text = String(value)
		.replace(/[\u0000-\u001f\u007f]/gu, '')
		.trim();
	return text ? text.slice(0, 200) : undefined;
}

function normalizePageSize(value: unknown): PdfExportInput['pageSize'] {
	if (value === 'A4' || value === 'LETTER' || value === 'LEGAL') return value;
	if (
		Array.isArray(value) &&
		value.length === 2 &&
		value.every(item => typeof item === 'number' && Number.isFinite(item) && item >= 144 && item <= 2880)
	) {
		return [value[0], value[1]];
	}
	return undefined;
}

function normalizeMargins(value: unknown): PdfExportInput['margins'] {
	if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 720) return value;
	if (!isRecord(value)) return undefined;
	return {
		top: normalizeMargin(value.top),
		right: normalizeMargin(value.right),
		bottom: normalizeMargin(value.bottom),
		left: normalizeMargin(value.left),
	};
}

function normalizeMargin(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 720 ? value : undefined;
}

function normalizeFilename(value: string): string {
	const safe = value
		.replace(/[\u0000-\u001f\u007f]/gu, '')
		.replace(/\.pdf$/iu, '')
		.replace(/[^A-Za-z0-9._ -]+/gu, '-')
		.replace(/\s+/gu, ' ')
		.trim()
		.slice(0, 120);
	return safe || 'document';
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
