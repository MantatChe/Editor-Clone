// SPDX-License-Identifier: MIT

import { AiProviderError } from './errors.js';
import type { TextChunk } from './types.js';

export interface JsonTextStreamOptions {
	readonly textPaths: readonly string[];
	readonly donePaths?: readonly string[];
	readonly doneValues?: readonly unknown[];
	readonly metadataPaths?: Readonly<Record<string, string>>;
}

export interface SseJsonTextStreamOptions extends JsonTextStreamOptions {
	readonly doneTokens?: readonly string[];
}

export async function* readPlainText(response: Response): AsyncIterable<TextChunk> {
	const reader = getResponseReader(response);
	const decoder = new TextDecoder();
	let index = 0;
	try {
		while (true) {
			const { value, done } = await reader.read();
			if (done) break;
			const text = decoder.decode(value, { stream: true });
			if (text) yield { text, index: index++ };
		}
		const tail = decoder.decode();
		if (tail) yield { text: tail, index: index++ };
	} finally {
		reader.releaseLock();
	}
}

export async function* readJsonLinesText(response: Response, options: JsonTextStreamOptions): AsyncIterable<TextChunk> {
	let buffer = '';
	let index = 0;
	for await (const text of readPlainText(response)) {
		buffer += text.text;
		let newline = buffer.indexOf('\n');
		while (newline !== -1) {
			const line = buffer.slice(0, newline).trim();
			buffer = buffer.slice(newline + 1);
			if (line) {
				const chunk = extractJsonChunk(parseJson(line), options, index);
				if (chunk?.done) return;
				if (chunk) {
					yield chunk;
					index++;
				}
			}
			newline = buffer.indexOf('\n');
		}
	}
	if (buffer.trim()) {
		const chunk = extractJsonChunk(parseJson(buffer.trim()), options, index);
		if (chunk && !chunk.done) yield chunk;
	}
}

export async function* readSseJsonText(
	response: Response,
	options: SseJsonTextStreamOptions,
): AsyncIterable<TextChunk> {
	let buffer = '';
	let index = 0;
	const doneTokens = new Set(options.doneTokens ?? ['[DONE]']);
	for await (const text of readPlainText(response)) {
		buffer += text.text.replace(/\r\n/gu, '\n');
		let boundary = buffer.indexOf('\n\n');
		while (boundary !== -1) {
			const event = buffer.slice(0, boundary);
			buffer = buffer.slice(boundary + 2);
			for (const data of readSseDataLines(event)) {
				if (doneTokens.has(data)) return;
				const chunk = extractJsonChunk(parseJson(data), options, index);
				if (chunk?.done) return;
				if (chunk) {
					yield chunk;
					index++;
				}
			}
			boundary = buffer.indexOf('\n\n');
		}
	}
	for (const data of readSseDataLines(buffer)) {
		if (doneTokens.has(data)) return;
		const chunk = extractJsonChunk(parseJson(data), options, index);
		if (chunk && !chunk.done) yield chunk;
	}
}

export function extractJsonText(value: unknown, paths: readonly string[]): string | null {
	for (const path of paths) {
		const resolved = getPath(value, path);
		if (typeof resolved === 'string' && resolved.length > 0) return resolved;
	}
	return null;
}

function extractJsonChunk(value: unknown, options: JsonTextStreamOptions, index: number): TextChunk | null {
	if (isDone(value, options)) return { text: '', index, done: true };
	const text = extractJsonText(value, options.textPaths);
	if (text === null) return null;
	return { text, index, metadata: extractMetadata(value, options.metadataPaths) };
}

function isDone(value: unknown, options: JsonTextStreamOptions): boolean {
	for (const path of options.donePaths ?? []) {
		const resolved = getPath(value, path);
		if ((options.doneValues ?? [true, 'stop', 'end', 'done']).includes(resolved)) return true;
	}
	return false;
}

function extractMetadata(
	value: unknown,
	paths: Readonly<Record<string, string>> | undefined,
): Record<string, unknown> | undefined {
	if (!paths) return undefined;
	const metadata: Record<string, unknown> = {};
	for (const [key, path] of Object.entries(paths)) {
		const resolved = getPath(value, path);
		if (resolved !== undefined) metadata[key] = resolved;
	}
	return Object.keys(metadata).length > 0 ? metadata : undefined;
}

function readSseDataLines(event: string): string[] {
	return event
		.split('\n')
		.map(line => line.trimEnd())
		.filter(line => line.startsWith('data:'))
		.map(line => line.slice(5).trim())
		.filter(Boolean);
}

function parseJson(line: string): unknown {
	try {
		return JSON.parse(line) as unknown;
	} catch (error) {
		throw new AiProviderError('AI stream emitted invalid JSON', {
			code: 'ai-stream-json',
			details: { line, error },
		});
	}
}

function getPath(value: unknown, path: string): unknown {
	const parts = path.split('.').filter(Boolean);
	let current = value;
	for (const part of parts) {
		if (current === null || current === undefined) return undefined;
		if (Array.isArray(current)) {
			const index = Number(part);
			current = Number.isInteger(index) ? current[index] : undefined;
			continue;
		}
		if (typeof current !== 'object') return undefined;
		current = (current as Record<string, unknown>)[part];
	}
	return current;
}

function getResponseReader(response: Response): ReadableStreamDefaultReader<Uint8Array> {
	const body = response.body;
	if (!body) throw new AiProviderError('AI response did not include a readable body', { code: 'ai-response-body' });
	return body.getReader();
}
