// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import {
	cloneSuggestion,
	createSuggestion,
	normalizeSuggestionId,
	suggestionIdFromMarkerName,
} from './suggestionutils.js';
import type { SerializedSuggestion, Suggestion, SuggestionInput, SuggestionUser } from './types.js';

export class TrackChangesRepository extends Observable {
	private readonly _suggestions = new Map<string, Suggestion>();
	private readonly _currentUser: Partial<SuggestionUser> | undefined;
	private readonly _now: () => number;

	constructor(options: { readonly currentUser?: Partial<SuggestionUser>; readonly now?: () => number } = {}) {
		super();
		this._currentUser = options.currentUser;
		this._now = options.now ?? Date.now;
		this.set('suggestions', []);
	}

	get suggestions(): readonly Suggestion[] {
		return this._snapshot();
	}

	get pendingSuggestions(): readonly Suggestion[] {
		return this._snapshot().filter(suggestion => suggestion.status === 'pending');
	}

	getSuggestion(suggestionId: string): Suggestion | null {
		const suggestion = this._suggestions.get(normalizeSuggestionId(suggestionId));
		return suggestion ? cloneSuggestion(suggestion) : null;
	}

	upsertSuggestion(input: SuggestionInput): Suggestion {
		const id = normalizeSuggestionId(input.id);
		const existing = this._suggestions.get(id);
		const next = existing
			? mergeSuggestion(existing, input, this._currentUser, this._now)
			: createSuggestion({ ...input, id }, this._currentUser, this._now);
		this._suggestions.set(id, next);
		this._emitSuggestions();
		return cloneSuggestion(next);
	}

	addConflict(a: string, b: string): void {
		const firstId = normalizeSuggestionId(a);
		const secondId = normalizeSuggestionId(b);
		if (firstId === secondId) return;
		let changed = false;
		for (const [id, other] of [
			[firstId, secondId],
			[secondId, firstId],
		] as const) {
			const suggestion = this._suggestions.get(id);
			if (!suggestion || suggestion.status !== 'pending' || suggestion.conflictsWith.includes(other)) continue;
			this._suggestions.set(id, {
				...suggestion,
				conflictsWith: [...suggestion.conflictsWith, other].sort(),
				updatedAt: new Date(this._now()).toISOString(),
			});
			changed = true;
		}
		if (changed) this._emitSuggestions();
	}

	accept(suggestionId: string, resolution = 'accepted'): Suggestion | null {
		return this._resolve(suggestionId, 'accepted', resolution);
	}

	reject(suggestionId: string, resolution = 'rejected'): Suggestion | null {
		return this._resolve(suggestionId, 'rejected', resolution);
	}

	importSerializedSuggestions(suggestions: readonly SerializedSuggestion[]): void {
		let changed = false;
		for (const input of suggestions) {
			const id = normalizeSuggestionId(input.id);
			const next = createSuggestion({ ...input, id }, this._currentUser, this._now);
			const previous = this._suggestions.get(id);
			if (!previous || JSON.stringify(previous) !== JSON.stringify(next)) {
				this._suggestions.set(id, next);
				changed = true;
			}
		}
		if (changed) this._emitSuggestions();
	}

	syncWithMarkerNames(markerNames: Iterable<string>): void {
		const liveIds = new Set<string>();
		for (const name of markerNames) {
			const id = suggestionIdFromMarkerName(name);
			if (id) liveIds.add(id);
		}

		let changed = false;
		for (const [id, suggestion] of this._suggestions) {
			if (suggestion.status !== 'pending') continue;
			if (liveIds.has(id)) continue;
			this._suggestions.set(id, {
				...suggestion,
				status: 'rejected',
				resolution: suggestion.resolution ?? 'marker removed',
				updatedAt: new Date(this._now()).toISOString(),
			});
			changed = true;
		}
		if (changed) this._emitSuggestions();
	}

	private _resolve(suggestionId: string, status: 'accepted' | 'rejected', resolution: string): Suggestion | null {
		const id = normalizeSuggestionId(suggestionId);
		const existing = this._suggestions.get(id);
		if (!existing) return null;
		const next: Suggestion = {
			...existing,
			status,
			resolution,
			updatedAt: new Date(this._now()).toISOString(),
		};
		this._suggestions.set(id, next);
		this._emitSuggestions();
		return cloneSuggestion(next);
	}

	private _snapshot(): Suggestion[] {
		return [...this._suggestions.values()]
			.map(cloneSuggestion)
			.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
	}

	private _emitSuggestions(): void {
		this.set('suggestions', this._snapshot());
	}
}

function mergeSuggestion(
	existing: Suggestion,
	input: SuggestionInput,
	fallbackAuthor: Partial<SuggestionUser> | undefined,
	now: () => number,
): Suggestion {
	const next = createSuggestion(
		{
			...existing,
			...input,
			id: existing.id,
			author: input.author ?? existing.author ?? fallbackAuthor,
			conflictsWith: input.conflictsWith ?? existing.conflictsWith,
			createdAt: input.createdAt ?? existing.createdAt,
			updatedAt: input.updatedAt ?? new Date(now()).toISOString(),
		},
		fallbackAuthor,
		now,
	);
	return next;
}
