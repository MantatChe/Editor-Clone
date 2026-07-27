// SPDX-License-Identifier: MIT

import { normalizeAsyncCollaborationState } from './normalization.js';
import type {
	AsyncCollaborationConflict,
	AsyncCollaborationState,
	AsyncCommentEntry,
	AsyncCommentThread,
	AsyncRevision,
	AsyncSuggestion,
	NormalizedAsyncCollaborationState,
} from './types.js';

interface MergeAccumulator {
	readonly conflicts: AsyncCollaborationConflict[];
}

export interface AsyncCollaborationStateMergeResult {
	readonly state: NormalizedAsyncCollaborationState;
	readonly conflicts: readonly AsyncCollaborationConflict[];
}

export function mergeAsyncCollaborationStates(
	...states: readonly (AsyncCollaborationState | null | undefined)[]
): NormalizedAsyncCollaborationState {
	return mergeAsyncCollaborationStateSet(states).state;
}

export function mergeAsyncCollaborationStateSet(
	states: readonly (AsyncCollaborationState | null | undefined)[],
): AsyncCollaborationStateMergeResult {
	const normalized = states.map(normalizeAsyncCollaborationState);
	const acc: MergeAccumulator = { conflicts: [] };
	return {
		state: normalizeAsyncCollaborationState({
			documentId: mergeDocumentId(normalized, acc),
			clientId: latestString(normalized.map(state => state.clientId)),
			baseVersion: maxNumber(normalized.map(state => state.baseVersion)),
			savedAt: latestString(normalized.map(state => state.savedAt)),
			comments: mergeCommentThreads(normalized.flatMap(state => state.comments)),
			suggestions: mergeSuggestions(normalized.flatMap(state => state.suggestions)),
			revisions: mergeRevisions(
				normalized.flatMap(state => state.revisions),
				acc,
			),
		}),
		conflicts: acc.conflicts,
	};
}

function mergeDocumentId(
	states: readonly NormalizedAsyncCollaborationState[],
	acc: MergeAccumulator,
): string | undefined {
	const ids = [...new Set(states.map(state => state.documentId).filter((id): id is string => !!id))];
	if (ids.length > 1) {
		acc.conflicts.push({
			kind: 'document-id-conflict',
			message: `Merged async collaboration states from different documents: ${ids.join(', ')}`,
		});
	}
	return ids[0];
}

function mergeCommentThreads(threads: readonly AsyncCommentThread[]): AsyncCommentThread[] {
	const byId = new Map<string, AsyncCommentThread>();
	for (const thread of threads) {
		const existing = byId.get(thread.id);
		byId.set(thread.id, existing ? mergeCommentThread(existing, thread) : cloneCommentThread(thread));
	}
	return [...byId.values()].sort(compareByCreatedThenId);
}

function mergeCommentThread(a: AsyncCommentThread, b: AsyncCommentThread): AsyncCommentThread {
	const newer = compareUpdated(a.updatedAt, b.updatedAt) >= 0 ? a : b;
	return {
		id: a.id,
		comments: mergeCommentEntries([...(a.comments ?? []), ...(b.comments ?? [])]),
		resolved: newer.resolved ?? a.resolved ?? b.resolved,
		createdAt: earliest(a.createdAt, b.createdAt),
		updatedAt: latest(a.updatedAt, b.updatedAt),
	};
}

function mergeCommentEntries(entries: readonly AsyncCommentEntry[]): AsyncCommentEntry[] {
	const byKey = new Map<string, AsyncCommentEntry>();
	for (const entry of entries) {
		byKey.set(commentEntryKey(entry), cloneCommentEntry(entry));
	}
	return [...byKey.values()].sort(
		(a, b) => compareStamp(a.createdAt, b.createdAt) || compareString(a.id, b.id) || a.body.localeCompare(b.body),
	);
}

function mergeSuggestions(suggestions: readonly AsyncSuggestion[]): AsyncSuggestion[] {
	const byId = new Map<string, AsyncSuggestion>();
	for (const suggestion of suggestions) {
		const existing = byId.get(suggestion.id);
		byId.set(suggestion.id, existing ? mergeSuggestion(existing, suggestion) : cloneSuggestion(suggestion));
	}
	return [...byId.values()].sort(compareByCreatedThenId);
}

function mergeSuggestion(a: AsyncSuggestion, b: AsyncSuggestion): AsyncSuggestion {
	const newer = chooseNewerSuggestion(a, b);
	const older = newer === a ? b : a;
	const conflictsWith = [...new Set([...(a.conflictsWith ?? []), ...(b.conflictsWith ?? [])])].sort();
	return {
		...older,
		...newer,
		id: a.id,
		type: newer.type,
		status: newer.status ?? older.status,
		createdAt: earliest(a.createdAt, b.createdAt),
		updatedAt: latest(a.updatedAt, b.updatedAt),
		conflictsWith: conflictsWith.length ? conflictsWith : undefined,
	};
}

function mergeRevisions(revisions: readonly AsyncRevision[], acc: MergeAccumulator): AsyncRevision[] {
	const byId = new Map<string, AsyncRevision>();
	for (const revision of revisions) {
		const existing = byId.get(revision.id);
		if (!existing) {
			byId.set(revision.id, cloneRevision(revision));
			continue;
		}
		if (existing.data === revision.data) {
			byId.set(revision.id, mergeSameRevision(existing, revision));
			continue;
		}
		const forked = forkRevisionId(revision, byId);
		byId.set(forked.id, forked);
		acc.conflicts.push({
			kind: 'revision-id-conflict',
			id: revision.id,
			message: `Revision ${revision.id} had different immutable data; preserved incoming copy as ${forked.id}`,
		});
	}
	return [...byId.values()].sort(compareByCreatedThenId);
}

function mergeSameRevision(a: AsyncRevision, b: AsyncRevision): AsyncRevision {
	const newer = compareUpdated(a.updatedAt, b.updatedAt) >= 0 ? a : b;
	return {
		...a,
		...newer,
		id: a.id,
		data: a.data,
		createdAt: earliest(a.createdAt, b.createdAt),
		updatedAt: latest(a.updatedAt, b.updatedAt),
	};
}

function forkRevisionId(revision: AsyncRevision, byId: ReadonlyMap<string, AsyncRevision>): AsyncRevision {
	const hash = stableHash(revision.data).slice(0, 8);
	let candidateId = `${revision.id}~${hash}`;
	let index = 2;
	while (byId.has(candidateId) && byId.get(candidateId)?.data !== revision.data) {
		candidateId = `${revision.id}~${hash}-${index++}`;
	}
	return { ...cloneRevision(revision), id: candidateId };
}

function cloneCommentThread(thread: AsyncCommentThread): AsyncCommentThread {
	return {
		...thread,
		comments: thread.comments?.map(cloneCommentEntry) ?? [],
	};
}

function cloneCommentEntry(entry: AsyncCommentEntry): AsyncCommentEntry {
	return { ...entry, author: entry.author ? { ...entry.author } : undefined };
}

function cloneSuggestion(suggestion: AsyncSuggestion): AsyncSuggestion {
	return {
		...suggestion,
		author: suggestion.author ? { ...suggestion.author } : undefined,
		conflictsWith: suggestion.conflictsWith ? [...suggestion.conflictsWith] : undefined,
	};
}

function cloneRevision(revision: AsyncRevision): AsyncRevision {
	return { ...revision, author: revision.author ? { ...revision.author } : undefined };
}

function chooseNewerSuggestion(a: AsyncSuggestion, b: AsyncSuggestion): AsyncSuggestion {
	const stamp = compareUpdated(a.updatedAt, b.updatedAt);
	if (stamp > 0) return a;
	if (stamp < 0) return b;
	const status = statusRank(a.status) - statusRank(b.status);
	if (status > 0) return a;
	if (status < 0) return b;
	return a.id.localeCompare(b.id) <= 0 ? a : b;
}

function statusRank(status: AsyncSuggestion['status']): number {
	if (status === 'accepted' || status === 'rejected') return 2;
	if (status === 'pending') return 1;
	return 0;
}

function commentEntryKey(entry: AsyncCommentEntry): string {
	return entry.id ?? `${entry.createdAt ?? ''}:${entry.author?.id ?? ''}:${entry.body}`;
}

function latestString(values: readonly (string | undefined)[]): string | undefined {
	return values
		.filter((value): value is string => !!value)
		.sort()
		.at(-1);
}

function maxNumber(values: readonly (number | undefined)[]): number | undefined {
	const numbers = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
	return numbers.length ? Math.max(...numbers) : undefined;
}

function latest(a: string | undefined, b: string | undefined): string | undefined {
	if (a && b) return a.localeCompare(b) >= 0 ? a : b;
	return a ?? b;
}

function earliest(a: string | undefined, b: string | undefined): string | undefined {
	if (a && b) return a.localeCompare(b) <= 0 ? a : b;
	return a ?? b;
}

function compareUpdated(a: string | undefined, b: string | undefined): number {
	return compareStamp(a, b);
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

function compareByCreatedThenId(
	a: { readonly createdAt?: string; readonly id: string },
	b: { readonly createdAt?: string; readonly id: string },
): number {
	return compareStamp(a.createdAt, b.createdAt) || a.id.localeCompare(b.id);
}

function stableHash(value: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < value.length; i++) {
		hash ^= value.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash.toString(36);
}
