// SPDX-License-Identifier: MIT

import mammoth from 'mammoth';
import { HTML_IMPORT_MIME_TYPE, type WordImportInput, type WordImportOptions, type WordImportResult } from './types.js';

const MAX_DOCX_BYTES = 50_000_000;
const ZIP_LOCAL_FILE_HEADER = 0x04034b50;

interface MammothMessageLike {
	readonly type?: string;
	readonly message?: string;
}

interface MammothConvertResult {
	readonly value: string;
	readonly messages?: readonly MammothMessageLike[];
}

interface MammothModuleLike {
	convertToHtml(input: { readonly buffer: Buffer }, options?: MammothOptionsLike): Promise<MammothConvertResult>;
}

interface MammothOptionsLike {
	readonly styleMap?: string[];
	readonly includeDefaultStyleMap?: boolean;
	readonly includeEmbeddedStyleMap?: boolean;
	readonly ignoreEmptyParagraphs?: boolean;
}

const mammothConverter = mammoth as MammothModuleLike;

export class WordImportController {
	async importDocx(input: WordImportInput): Promise<WordImportResult> {
		const bytes = normalizeDocxBytes(input.bytes);
		const converted = await mammothConverter.convertToHtml(
			{ buffer: Buffer.from(bytes) },
			buildMammothOptions(input.options),
		);
		return {
			html: normalizeHtml(converted.value),
			filename: normalizeImportedFilename(input.filename),
			mimeType: HTML_IMPORT_MIME_TYPE,
			messages: (converted.messages ?? []).map(message => ({
				type: normalizeMessagePart(message.type, 'warning'),
				message: normalizeMessagePart(message.message, 'Word import conversion message'),
			})),
		};
	}
}

export function decodeWordImportBody(raw: unknown, fallbackFilename?: unknown): WordImportInput {
	if (raw instanceof Uint8Array) {
		return { bytes: normalizeDocxBytes(raw), filename: normalizeImportedFilename(fallbackFilename) };
	}
	if (!isRecord(raw)) throw new Error('Word import request body must be a JSON object or .docx byte stream');
	const dataBase64 = firstString(raw.dataBase64, raw.base64, raw.fileBase64);
	if (!dataBase64) throw new Error('Word import requires a dataBase64 field');
	return {
		bytes: decodeBase64Docx(dataBase64),
		filename: normalizeImportedFilename(raw.filename ?? fallbackFilename),
		options: normalizeWordImportOptions(raw.options),
	};
}

export function normalizeImportedFilename(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined;
	const safe = stripControlCharacters(String(value))
		.replace(/[^A-Za-z0-9._ -]+/gu, '-')
		.replace(/\s+/gu, ' ')
		.trim()
		.slice(0, 160);
	return safe || undefined;
}

function buildMammothOptions(options: WordImportOptions | undefined): MammothOptionsLike | undefined {
	if (!options) return undefined;
	return {
		styleMap: options.styleMap ? [...options.styleMap] : undefined,
		includeDefaultStyleMap: options.includeDefaultStyleMap,
		includeEmbeddedStyleMap: options.includeEmbeddedStyleMap,
		ignoreEmptyParagraphs: options.ignoreEmptyParagraphs,
	};
}

function normalizeWordImportOptions(value: unknown): WordImportOptions | undefined {
	if (!isRecord(value)) return undefined;
	const styleMap = Array.isArray(value.styleMap)
		? value.styleMap
				.map(entry => (typeof entry === 'string' ? entry.trim() : ''))
				.filter(Boolean)
				.slice(0, 200)
		: undefined;
	return {
		styleMap: styleMap && styleMap.length > 0 ? styleMap : undefined,
		includeDefaultStyleMap:
			typeof value.includeDefaultStyleMap === 'boolean' ? value.includeDefaultStyleMap : undefined,
		includeEmbeddedStyleMap:
			typeof value.includeEmbeddedStyleMap === 'boolean' ? value.includeEmbeddedStyleMap : undefined,
		ignoreEmptyParagraphs:
			typeof value.ignoreEmptyParagraphs === 'boolean' ? value.ignoreEmptyParagraphs : undefined,
	};
}

function normalizeHtml(value: string): string {
	const html = stripControlCharacters(value).trim();
	return html || '<p></p>';
}

function normalizeMessagePart(value: unknown, fallback: string): string {
	if (typeof value !== 'string') return fallback;
	const text = stripControlCharacters(value).trim();
	return text || fallback;
}

function firstString(...values: readonly unknown[]): string | undefined {
	for (const value of values) {
		if (typeof value === 'string' && value.trim()) return value;
	}
	return undefined;
}

function decodeBase64Docx(value: string): Uint8Array {
	const normalized = value.replace(/\s+/gu, '');
	if (!/^[A-Za-z0-9+/]*={0,2}$/u.test(normalized) || normalized.length % 4 === 1) {
		throw new Error('Word import dataBase64 is not valid base64');
	}
	return normalizeDocxBytes(Buffer.from(normalized, 'base64'));
}

function normalizeDocxBytes(value: Uint8Array): Uint8Array {
	if (value.byteLength === 0) throw new Error('Word import requires non-empty .docx bytes');
	if (value.byteLength > MAX_DOCX_BYTES) throw new Error('Word import .docx is too large');
	if (
		value.byteLength < 4 ||
		Buffer.from(value.buffer, value.byteOffset, 4).readUInt32LE(0) !== ZIP_LOCAL_FILE_HEADER
	) {
		throw new Error('Word import requires a .docx zip package');
	}
	return new Uint8Array(value);
}

function stripControlCharacters(value: string): string {
	return [...value]
		.filter(character => {
			const code = character.codePointAt(0) ?? 0;
			return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127);
		})
		.join('');
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
