// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import {
	cloneDiffResult,
	cloneRevision,
	createRevision,
	diffRevisions,
	normalizeRevisionId,
	normalizeRevisionName,
} from './revisionutils.js';
import type { Revision, RevisionAuthor, RevisionDiffResult, RevisionInput } from './types.js';

export class RevisionHistoryRepository extends Observable {
	private readonly _revisions = new Map<string, Revision>();
	private readonly _currentUser: Partial<RevisionAuthor> | undefined;
	private readonly _now: () => number;
	private _currentDiff: RevisionDiffResult | null = null;

	constructor(options: { readonly currentUser?: Partial<RevisionAuthor>; readonly now?: () => number } = {}) {
		super();
		this._currentUser = options.currentUser;
		this._now = options.now ?? Date.now;
		this.set({ revisions: [], currentDiff: null });
	}

	get revisions(): readonly Revision[] {
		return this._snapshot();
	}

	get currentDiff(): RevisionDiffResult | null {
		return this._currentDiff ? cloneDiffResult(this._currentDiff) : null;
	}

	get latestRevision(): Revision | null {
		return this._snapshot().at(-1) ?? null;
	}

	getRevision(revisionId: string): Revision | null {
		const revision = this._revisions.get(normalizeRevisionId(revisionId));
		return revision ? cloneRevision(revision) : null;
	}

	addRevision(input: RevisionInput): Revision {
		const id = normalizeRevisionId(input.id);
		const revision = createRevision(
			{
				...input,
				id,
				name: normalizeRevisionName(input.name, this._defaultRevisionName(input.automatic === true)),
			},
			this._currentUser,
			this._now,
		);
		this._revisions.set(id, revision);
		this._emitRevisions();
		return cloneRevision(revision);
	}

	importRevisions(revisions: readonly RevisionInput[]): void {
		let changed = false;
		for (const input of revisions) {
			const revision = createRevision(input, this._currentUser, this._now);
			const previous = this._revisions.get(revision.id);
			if (!previous || JSON.stringify(previous) !== JSON.stringify(revision)) {
				this._revisions.set(revision.id, revision);
				changed = true;
			}
		}
		if (changed) this._emitRevisions();
	}

	compare(fromRevisionId: string, toRevisionId: string): RevisionDiffResult | null {
		const from = this._revisions.get(normalizeRevisionId(fromRevisionId));
		const to = this._revisions.get(normalizeRevisionId(toRevisionId));
		if (!from || !to) return null;
		this._currentDiff = diffRevisions(from, to);
		this.set('currentDiff', cloneDiffResult(this._currentDiff));
		return cloneDiffResult(this._currentDiff);
	}

	clearDiff(): void {
		if (!this._currentDiff) return;
		this._currentDiff = null;
		this.set('currentDiff', null);
	}

	private _snapshot(): Revision[] {
		return [...this._revisions.values()]
			.map(cloneRevision)
			.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
	}

	private _emitRevisions(): void {
		this.set('revisions', this._snapshot());
	}

	private _defaultRevisionName(automatic: boolean): string {
		const index = this._revisions.size + 1;
		return automatic ? `Automatic revision ${index}` : `Revision ${index}`;
	}
}
