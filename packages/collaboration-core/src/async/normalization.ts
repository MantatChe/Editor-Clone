// SPDX-License-Identifier: MIT

import {
	ASYNC_COLLABORATION_SCHEMA_VERSION,
	type AsyncCollaborationState,
	type AsyncCommentEntry,
	type AsyncCommentThread,
	type AsyncRevision,
	type AsyncSuggestion,
	type NormalizedAsyncCollaborationState,
} from './types.js';

export function normalizeAsyncCollaborationState(
	state: AsyncCollaborationState | null | undefined,
): NormalizedAsyncCollaborationState {
	const value = state && typeof state === 'object' ? state : {};
	return {
		schemaVersion: ASYNC_COLLABORATION_SCHEMA_VERSION,
		documentId: normalizeOptionalString(value.documentId),
		clientId: normalizeOptionalString(value.clientId),
		baseVersion: normalizeNonNegativeInteger(value.baseVersion),
		savedAt: normalizeOptionalString(value.savedAt),
		comments: normalizeComments(value.comments),
		suggestions: normalizeSuggestions(value.suggestions),
		revisions: normalizeRevisions(value.revisions),
	};
}

export function cloneAsyncCollaborationState(
	state: AsyncCollaborationState | null | undefined,
): NormalizedAsyncCollaborationState {
	return normalizeAsyncCollaborationState(state);
}

function normalizeComments(threads: AsyncCollaborationState['comments']): AsyncCommentThread[] {
	if (!Array.isArray(threads)) return [];
	const out: AsyncCommentThread[] = [];
	for (const thread of threads) {
		const id = normalizeOptionalString(thread?.id);
		if (!id) continue;
		out.push({
			id,
			comments: normalizeCommentEntries(thread.comments),
			resolved: thread.resolved === undefined ? undefined : thread.resolved === true,
			createdAt: normalizeOptionalString(thread.createdAt),
			updatedAt: normalizeOptionalString(thread.updatedAt),
		});
	}
	return out.sort(compareByCreatedThenId);
}

function normalizeCommentEntries(entries: AsyncCommentThread['comments']): AsyncCommentEntry[] {
	if (!Array.isArray(entries)) return [];
	const out: AsyncCommentEntry[] = [];
	for (const entry of entries) {
		const body = normalizePayloadString(entry?.body);
		if (body === null) continue;
		out.push({
			id: normalizeOptionalString(entry.id),
			author: normalizeUser(entry.author),
			body,
			createdAt: normalizeOptionalString(entry.createdAt),
		});
	}
	return out.sort(
		(a, b) => compareStamp(a.createdAt, b.createdAt) || compareString(a.id, b.id) || a.body.localeCompare(b.body),
	);
}

function normalizeSuggestions(suggestions: AsyncCollaborationState['suggestions']): AsyncSuggestion[] {
	if (!Array.isArray(suggestions)) return [];
	const out: AsyncSuggestion[] = [];
	for (const suggestion of suggestions) {
		const id = normalizeOptionalString(suggestion?.id);
		if (!id || (suggestion.type !== 'insertion' && suggestion.type !== 'deletion')) continue;
		out.push({
			id,
			type: suggestion.type,
			status: normalizeSuggestionStatus(suggestion.status),
			author: normalizeUser(suggestion.author),
			createdAt: normalizeOptionalString(suggestion.createdAt),
			updatedAt: normalizeOptionalString(suggestion.updatedAt),
			originalText: normalizeOptionalPayloadString(suggestion.originalText),
			proposedText: normalizeOptionalPayloadString(suggestion.proposedText),
			conflictsWith: normalizeStringList(suggestion.conflictsWith),
			resolution: normalizeOptionalString(suggestion.resolution),
		});
	}
	return out.sort(compareByCreatedThenId);
}

function normalizeRevisions(revisions: AsyncCollaborationState['revisions']): AsyncRevision[] {
	if (!Array.isArray(revisions)) return [];
	const out: AsyncRevision[] = [];
	for (const revision of revisions) {
		const id = normalizeOptionalString(revision?.id);
		const data = typeof revision?.data === 'string' ? revision.data : null;
		if (!id || data === null) continue;
		out.push({
			id,
			name: normalizeOptionalString(revision.name),
			data,
			author: normalizeUser(revision.author),
			createdAt: normalizeOptionalString(revision.createdAt),
			updatedAt: normalizeOptionalString(revision.updatedAt),
			automatic: revision.automatic === undefined ? undefined : revision.automatic === true,
			reason: normalizeOptionalString(revision.reason),
		});
	}
	return out.sort(compareByCreatedThenId);
}

function normalizeUser(user: unknown): Partial<{ id: string; name: string; color: string }> | undefined {
	if (!user || typeof user !== 'object') return undefined;
	const raw = user as Partial<{ id: unknown; name: unknown; color: unknown }>;
	const value = {
		id: normalizeOptionalString(raw.id),
		name: normalizeOptionalString(raw.name),
		color: normalizeOptionalString(raw.color),
	};
	return value.id || value.name || value.color ? value : undefined;
}

function normalizeSuggestionStatus(status: unknown): AsyncSuggestion['status'] {
	return status === 'accepted' || status === 'rejected' || status === 'pending' ? status : undefined;
}

function normalizeStringList(values: unknown): string[] | undefined {
	if (!Array.isArray(values)) return undefined;
	const unique = [...new Set(values.map(normalizeOptionalString).filter((value): value is string => !!value))].sort();
	return unique.length ? unique : undefined;
}

function normalizePayloadString(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}

function normalizeOptionalPayloadString(value: unknown): string | undefined {
	return typeof value === 'string' ? value : undefined;
}

function normalizeOptionalString(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed.length ? trimmed : undefined;
}

function normalizeNonNegativeInteger(value: unknown): number | undefined {
	if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
	return Math.max(0, Math.floor(value));
}

function compareByCreatedThenId(
	a: { readonly createdAt?: string; readonly id: string },
	b: { readonly createdAt?: string; readonly id: string },
): number {
	return compareStamp(a.createdAt, b.createdAt) || a.id.localeCompare(b.id);
}

function compareStamp(a: string | undefined, b: string | undefined): number {
	if (a && b) return a.localeCompare(b);
	if (a) return -1;
	if (b) return 1;
	return 0;
}

function compareString(a: string | undefined, b: string | undefined): number {
	if (a && b) return a.localeCompare(b);
	if (a) return -1;
	if (b) return 1;
	return 0;
}
