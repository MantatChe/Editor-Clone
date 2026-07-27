// SPDX-License-Identifier: MIT

import { createWordDocx } from './worddocx.js';
import { WORD_DOCX_MIME_TYPE, type WordExportInput, type WordExportResult } from './types.js';

export class WordExportController {
	exportDocx(input: WordExportInput): WordExportResult {
		const html = normalizeHtml(input.html);
		const filename = normalizeFilename(input.filename ?? input.title ?? 'document');
		return {
			bytes: createWordDocx({ ...input, html }),
			filename: `${filename}.docx`,
			mimeType: WORD_DOCX_MIME_TYPE,
		};
	}
}

export function decodeWordExportBody(raw: unknown): WordExportInput {
	if (!isRecord(raw)) throw new Error('Word export request body must be a JSON object');
	return {
		html: normalizeHtml(raw.html),
		title: normalizeOptionalText(raw.title),
		creator: normalizeOptionalText(raw.creator),
		filename: normalizeOptionalText(raw.filename),
	};
}

function normalizeHtml(value: unknown): string {
	if (typeof value !== 'string' || !value.trim()) throw new Error('Word export requires a non-empty html string');
	if (value.length > 5_000_000) throw new Error('Word export html is too large');
	return value;
}

function normalizeOptionalText(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined;
	const text = String(value)
		.replace(/[\u0000-\u001f\u007f]/gu, '')
		.trim();
	return text ? text.slice(0, 200) : undefined;
}

function normalizeFilename(value: string): string {
	const safe = value
		.replace(/[\u0000-\u001f\u007f]/gu, '')
		.replace(/\.docx$/iu, '')
		.replace(/[^A-Za-z0-9._ -]+/gu, '-')
		.replace(/\s+/gu, ' ')
		.trim()
		.slice(0, 120);
	return safe || 'document';
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
