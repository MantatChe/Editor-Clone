// SPDX-License-Identifier: MIT

import type { AiReviewCategory, AiReviewIssueInput, AiReviewSeverity } from './types.js';

const DEFAULT_CATEGORY: AiReviewCategory = 'clarity';
const DEFAULT_SEVERITY: AiReviewSeverity = 'medium';
const VALID_SEVERITIES = new Set<AiReviewSeverity>(['info', 'low', 'medium', 'high']);

export function parseAiReviewResponse(text: string): readonly AiReviewIssueInput[] {
	const parsed = JSON.parse(extractJsonPayload(text)) as unknown;
	const rawIssues = Array.isArray(parsed)
		? parsed
		: parsed && typeof parsed === 'object' && Array.isArray((parsed as { issues?: unknown }).issues)
			? (parsed as { issues: unknown[] }).issues
			: [];
	return rawIssues.map((issue, index) => normalizeIssue(issue, index)).filter(issue => issue !== null);
}

function extractJsonPayload(text: string): string {
	const trimmed = text.trim();
	const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu);
	if (fenced) return fenced[1]!.trim();
	const objectStart = trimmed.indexOf('{');
	const objectEnd = trimmed.lastIndexOf('}');
	if (objectStart !== -1 && objectEnd > objectStart) return trimmed.slice(objectStart, objectEnd + 1);
	const arrayStart = trimmed.indexOf('[');
	const arrayEnd = trimmed.lastIndexOf(']');
	if (arrayStart !== -1 && arrayEnd > arrayStart) return trimmed.slice(arrayStart, arrayEnd + 1);
	return trimmed;
}

function normalizeIssue(raw: unknown, index: number): AiReviewIssueInput | null {
	if (!raw || typeof raw !== 'object') return null;
	const record = raw as Record<string, unknown>;
	const originalText = firstString(record.originalText, record.quote, record.text, record.source)?.trim();
	if (!originalText) return null;
	const suggestedText = firstString(record.suggestedText, record.replacement, record.suggestion, record.fix)?.trim();
	const comment = firstString(record.comment, record.rationale, record.reason, record.message)?.trim();
	if (!suggestedText && !comment) return null;
	const severity = normalizeSeverity(firstString(record.severity));
	return {
		id: firstString(record.id)?.trim() || `ai-review-issue-${index + 1}`,
		category:
			(firstString(record.category, record.kind, record.type)?.trim() as AiReviewCategory) || DEFAULT_CATEGORY,
		severity,
		originalText,
		suggestedText: suggestedText || undefined,
		comment: comment || undefined,
	};
}

function firstString(...values: unknown[]): string | undefined {
	for (const value of values) {
		if (typeof value === 'string') return value;
	}
	return undefined;
}

function normalizeSeverity(value: string | undefined): AiReviewSeverity {
	const normalized = value?.trim().toLowerCase() as AiReviewSeverity | undefined;
	return normalized && VALID_SEVERITIES.has(normalized) ? normalized : DEFAULT_SEVERITY;
}
