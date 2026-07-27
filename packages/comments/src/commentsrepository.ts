// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import {
	cloneCommentThread,
	createCommentEntry,
	createCommentThread,
	normalizeCommentThreadId,
	threadIdFromCommentMarkerName,
} from './commentutils.js';
import type {
	AddCommentEventData,
	CommentEntry,
	CommentInput,
	CommentThread,
	CommentThreadInput,
	CommentUser,
	SerializedCommentThread,
} from './types.js';

export class CommentsRepository extends Observable {
	private readonly _threads = new Map<string, CommentThread>();
	private readonly _currentUser: Partial<CommentUser> | undefined;
	private readonly _now: () => number;

	constructor(options: { readonly currentUser?: Partial<CommentUser>; readonly now?: () => number } = {}) {
		super();
		this._currentUser = options.currentUser;
		this._now = options.now ?? Date.now;
		this.set('threads', []);
	}

	get threads(): readonly CommentThread[] {
		return this._snapshot();
	}

	getThread(threadId: string): CommentThread | null {
		const thread = this._threads.get(normalizeCommentThreadId(threadId));
		return thread ? cloneCommentThread(thread) : null;
	}

	upsertThread(input: CommentThreadInput): CommentThread {
		const id = normalizeCommentThreadId(input.id);
		const existing = this._threads.get(id);
		const next = existing
			? mergeThread(existing, input, this._currentUser, this._now)
			: createCommentThread({ ...input, id }, this._currentUser, this._now);
		this._threads.set(id, next);
		this._emitThreads();
		for (const comment of addedComments(existing, next)) {
			this._fireAddComment(next, comment, false);
		}
		return cloneCommentThread(next);
	}

	reply(threadId: string, input: CommentInput): CommentThread | null {
		const id = normalizeCommentThreadId(threadId);
		const existing = this._threads.get(id);
		if (!existing) return null;
		const reply = createCommentEntry(input, this._currentUser, this._now);
		const next: CommentThread = {
			...existing,
			comments: [...existing.comments, reply],
			updatedAt: reply.createdAt,
		};
		this._threads.set(id, next);
		this._emitThreads();
		this._fireAddComment(next, reply, false);
		return cloneCommentThread(next);
	}

	resolve(threadId: string, resolved = true): CommentThread | null {
		const id = normalizeCommentThreadId(threadId);
		const existing = this._threads.get(id);
		if (!existing) return null;
		const next: CommentThread = {
			...existing,
			resolved,
			updatedAt: new Date(this._now()).toISOString(),
		};
		this._threads.set(id, next);
		this._emitThreads();
		return cloneCommentThread(next);
	}

	remove(threadId: string): boolean {
		const removed = this._threads.delete(normalizeCommentThreadId(threadId));
		if (removed) this._emitThreads();
		return removed;
	}

	importSerializedThreads(threads: readonly SerializedCommentThread[]): void {
		let changed = false;
		for (const input of threads) {
			const id = normalizeCommentThreadId(input.id);
			const next = createCommentThread({ ...input, id }, this._currentUser, this._now);
			const previous = this._threads.get(id);
			if (!previous || JSON.stringify(previous) !== JSON.stringify(next)) {
				this._threads.set(id, next);
				changed = true;
				for (const comment of addedComments(previous, next)) {
					this._fireAddComment(next, comment, true);
				}
			}
		}
		if (changed) this._emitThreads();
	}

	syncWithMarkerNames(markerNames: Iterable<string>): void {
		const liveIds = new Set<string>();
		let changed = false;
		for (const name of markerNames) {
			const id = threadIdFromCommentMarkerName(name);
			if (!id) continue;
			liveIds.add(id);
			if (!this._threads.has(id)) {
				this._threads.set(id, createCommentThread({ id }, this._currentUser, this._now));
				changed = true;
			}
		}
		for (const id of [...this._threads.keys()]) {
			if (!liveIds.has(id)) {
				this._threads.delete(id);
				changed = true;
			}
		}
		if (changed) this._emitThreads();
	}

	private _snapshot(): CommentThread[] {
		return [...this._threads.values()]
			.map(cloneCommentThread)
			.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
	}

	private _emitThreads(): void {
		this.set('threads', this._snapshot());
	}

	private _fireAddComment(thread: CommentThread, comment: CommentEntry, isFromAdapter: boolean): void {
		this.fire('addComment', {
			thread: cloneCommentThread(thread),
			comment: cloneCommentEntry(comment),
			isFromAdapter,
		} satisfies AddCommentEventData);
	}
}

function addedComments(previous: CommentThread | undefined, next: CommentThread): CommentEntry[] {
	const previousIds = new Set((previous?.comments ?? []).map(comment => comment.id));
	return next.comments.filter(comment => !previousIds.has(comment.id));
}

function cloneCommentEntry(comment: CommentEntry): CommentEntry {
	return {
		...comment,
		author: { ...comment.author },
	};
}

function mergeThread(
	existing: CommentThread,
	input: CommentThreadInput,
	fallbackAuthor: Partial<CommentUser> | undefined,
	now: () => number,
): CommentThread {
	const comments = input.comments
		? input.comments.map(comment => createCommentEntry(comment, fallbackAuthor, now))
		: existing.comments;
	return {
		...existing,
		comments,
		resolved: input.resolved ?? existing.resolved,
		createdAt: input.createdAt ?? existing.createdAt,
		updatedAt: input.updatedAt ?? comments.at(-1)?.createdAt ?? existing.updatedAt,
	};
}
