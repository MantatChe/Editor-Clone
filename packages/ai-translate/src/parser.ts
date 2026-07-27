// SPDX-License-Identifier: MIT

import type { AiTranslateResultInput } from './types.js';

export function parseAiTranslateResponse(raw: string): AiTranslateResultInput[] {
	const text = extractJsonPayload(raw);
	const parsed = JSON.parse(text) as unknown;
	const rows = selectRows(parsed);
	return rows
		.map((row, index) => normalizeTranslation(row, index))
		.filter((translation): translation is AiTranslateResultInput => translation !== null);
}

function selectRows(parsed: unknown): unknown[] {
	if (Array.isArray(parsed)) return parsed;
	if (!parsed || typeof parsed !== 'object') return [];
	const record = parsed as Record<string, unknown>;
	const rows = record.translations ?? record.segments ?? record.results;
	return Array.isArray(rows) ? rows : [];
}

function normalizeTranslation(row: unknown, index: number): AiTranslateResultInput | null {
	if (!row || typeof row !== 'object') return null;
	const record = row as Record<string, unknown>;
	const id = stringValue(record.id ?? record.segmentId ?? record.key) ?? `ai-translate-segment-${index + 1}`;
	const translatedText = stringValue(
		record.translatedText ?? record.translation ?? record.text ?? record.replacement ?? record.value,
	);
	if (translatedText === null) return null;
	return { id, translatedText };
}

function extractJsonPayload(raw: string): string {
	const trimmed = raw.trim();
	const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/iu.exec(trimmed);
	return fenced?.[1]?.trim() ?? trimmed;
}

function stringValue(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}
