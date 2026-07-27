// SPDX-License-Identifier: MIT

import {
	HTML_IMPORT_MIME_TYPE,
	type WordImportClient,
	type WordImportRequest,
	type WordImportResult,
} from './types.js';

interface ServerImportResponse {
	readonly html?: unknown;
	readonly filename?: unknown;
	readonly mimeType?: unknown;
	readonly messages?: unknown;
}

export class HttpWordImportClient implements WordImportClient {
	constructor(private readonly _endpoint: string) {}

	async importWord(request: WordImportRequest): Promise<WordImportResult> {
		const response = await fetch(this._endpoint, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				dataBase64: bytesToBase64(await sourceToBytes(request.file)),
				filename: request.filename,
				options: exportImportOptions(request),
			}),
		});
		if (!response.ok) throw new Error(`Word import failed with HTTP ${response.status}`);
		const contentType = response.headers.get('content-type') ?? '';
		if (/\bjson\b/iu.test(contentType))
			return normalizeServerResponse((await response.json()) as ServerImportResponse);
		return {
			html: await response.text(),
			filename: request.filename,
			mimeType: HTML_IMPORT_MIME_TYPE,
			messages: [],
		};
	}
}

export async function sourceToBytes(source: WordImportRequest['file']): Promise<Uint8Array> {
	if (source instanceof Blob) return new Uint8Array(await source.arrayBuffer());
	if (source instanceof ArrayBuffer) return new Uint8Array(source);
	if (ArrayBuffer.isView(source)) return new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
	throw new Error('Word import requires a Blob, ArrayBuffer, or typed-array file source');
}

export function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	const chunkSize = 0x8000;
	for (let offset = 0; offset < bytes.length; offset += chunkSize) {
		const chunk = bytes.subarray(offset, offset + chunkSize);
		binary += String.fromCharCode(...chunk);
	}
	return btoa(binary);
}

function normalizeServerResponse(value: ServerImportResponse): WordImportResult {
	if (typeof value.html !== 'string') throw new Error('Word import server response must include html');
	return {
		html: value.html,
		filename: typeof value.filename === 'string' ? value.filename : undefined,
		mimeType: HTML_IMPORT_MIME_TYPE,
		messages: normalizeMessages(value.messages),
	};
}

function normalizeMessages(value: unknown): WordImportResult['messages'] {
	if (!Array.isArray(value)) return [];
	return value
		.map(message => {
			if (!message || typeof message !== 'object') return null;
			const record = message as Record<string, unknown>;
			return {
				type: typeof record.type === 'string' ? record.type : 'warning',
				message: typeof record.message === 'string' ? record.message : 'Word import conversion message',
			};
		})
		.filter((message): message is { readonly type: string; readonly message: string } => message !== null);
}

function exportImportOptions(request: WordImportRequest): Record<string, unknown> | undefined {
	const options = {
		styleMap: request.styleMap,
		includeDefaultStyleMap: request.includeDefaultStyleMap,
		includeEmbeddedStyleMap: request.includeEmbeddedStyleMap,
		ignoreEmptyParagraphs: request.ignoreEmptyParagraphs,
	};
	return Object.values(options).some(value => value !== undefined) ? options : undefined;
}
