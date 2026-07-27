// SPDX-License-Identifier: MIT

import type { MentionFeedDefinition, MentionItem, MentionMarker, NormalizedMention } from './types.js';
import { DEFAULT_MENTION_MARKERS, DEFAULT_MENTION_RESULT_LIMIT } from './constants.js';

export interface MentionQueryMatch {
	readonly marker: MentionMarker;
	readonly query: string;
	readonly markerStart: number;
}

const WORDISH_QUERY = '[\\p{L}\\p{N}_\\-/+:.@ ]*';
const MENTION_QUERY_BOUNDARY = '[\\s`]';
const MARKER_EQUIVALENTS: Readonly<Record<string, readonly string[]>> = {
	'@': ['@', '＠'],
	'#': ['#', '＃'],
};

export function normalizeMentionItem(item: MentionItem, marker: MentionMarker = '@'): NormalizedMention | null {
	const id = normalizeMentionId(item.id);
	const name = normalizeMentionName(item.name ?? item.text);
	if (!id || !name) return null;
	return {
		...item,
		id,
		name,
		marker: item.marker ?? marker,
	};
}

export function normalizeMentionId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

export function normalizeMentionName(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().replace(/\s+/g, ' ');
	return trimmed.length > 0 ? trimmed : null;
}

export function mentionFromModelValue(value: unknown): NormalizedMention | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const raw = value as Partial<MentionItem>;
	return normalizeMentionItem(
		{
			id: String(raw.id ?? ''),
			name: String(raw.name ?? raw.text ?? ''),
			marker: typeof raw.marker === 'string' ? raw.marker : undefined,
			insertText: typeof raw.insertText === 'string' ? raw.insertText : undefined,
			userId: typeof raw.userId === 'string' ? raw.userId : undefined,
			description: typeof raw.description === 'string' ? raw.description : undefined,
			payload: raw.payload,
		},
		typeof raw.marker === 'string' ? raw.marker : '@',
	);
}

export function mentionLabel(mention: Pick<NormalizedMention, 'marker' | 'name'>): string {
	return `${mention.marker}${mention.name}`;
}

export function mentionThreadId(mention: Pick<NormalizedMention, 'id' | 'marker'>): string {
	return `mention-${sanitizeThreadPart(String(mention.marker))}-${sanitizeThreadPart(mention.id)}`;
}

export function shouldSearchFeed(feed: MentionFeedDefinition, query: string): boolean {
	return query.length >= (feed.minimumCharacters ?? 0);
}

export function limitMentionItems(
	items: readonly MentionItem[],
	marker: MentionMarker,
	limit = DEFAULT_MENTION_RESULT_LIMIT,
): NormalizedMention[] {
	if (limit <= 0) return [];
	const out: NormalizedMention[] = [];
	for (const item of items) {
		const normalized = normalizeMentionItem(item, marker);
		if (!normalized) continue;
		out.push(normalized);
		if (out.length >= limit) break;
	}
	return out;
}

export function matchMentionQuery(
	textBefore: string,
	markers: readonly MentionMarker[] = DEFAULT_MENTION_MARKERS,
): MentionQueryMatch | null {
	const markerAlternatives = markers
		.filter(marker => marker.length > 0)
		.flatMap(marker => markerEquivalents(marker).map(variant => ({ marker, variant })))
		.sort((a, b) => b.variant.length - a.variant.length);
	const escaped = markerAlternatives.map(({ variant }) => escapeRegExp(variant)).join('|');
	if (!escaped || markerAlternatives.length === 0) return null;
	const pattern = new RegExp(`(^|${MENTION_QUERY_BOUNDARY})(${escaped})(${WORDISH_QUERY})$`, 'u');
	const match = textBefore.match(pattern);
	if (!match) return null;
	const matchedMarker = match[2];
	const marker = markerAlternatives.find(candidate => candidate.variant === matchedMarker)?.marker;
	if (!marker || !matchedMarker) return null;
	const query = match[3] ?? '';
	if (query.length > 0 && query.trim().length === 0) return null;
	return {
		marker,
		query,
		markerStart: textBefore.length - matchedMarker.length - query.length,
	};
}

export function textContainsMentionMarker(text: string, marker: MentionMarker): boolean {
	if (!text) return false;
	return markerEquivalents(marker).some(variant => text.includes(variant) || variant.includes(text));
}

export function filterStaticMentionItems(
	items: readonly MentionItem[],
	query: string,
	marker: MentionMarker,
	limit?: number,
): NormalizedMention[] {
	const normalizedQuery = query.trim().toLowerCase();
	const filtered = normalizedQuery
		? items.filter(item => {
			const id = item.id.toLowerCase();
			const name = (normalizeMentionName(item.name ?? item.text) ?? '').toLowerCase();
			return id.includes(normalizedQuery) || name.includes(normalizedQuery);
		})
		: items;
	return limitMentionItems(filtered, marker, limit);
}

function sanitizeThreadPart(value: string): string {
	return (
		value
			.toLowerCase()
			.replace(/[^a-z0-9_-]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'mention'
	);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function markerEquivalents(marker: MentionMarker): readonly string[] {
	return MARKER_EQUIVALENTS[marker] ?? [marker];
}
