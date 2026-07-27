// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { model } from '@editor-clone/engine';
import { commentMarkerName, normalizeCommentThreadId } from '../commentutils.js';
import type { CommentsRepository } from '../commentsrepository.js';
import type { CommentInput, CommentThread, CommentUser } from '../types.js';

export interface AddCommentThreadCommandOptions {
	readonly id?: string;
	readonly body?: string;
	readonly author?: Partial<CommentUser>;
	readonly createdAt?: string;
	readonly range?: model.Range;
}

export default class AddCommentThreadCommand extends Command {
	constructor(
		private readonly _repository: CommentsRepository,
		private readonly _currentUser: () => Partial<CommentUser> | undefined,
	) {
		super();
	}

	override execute(options: AddCommentThreadCommandOptions = {}): CommentThread | null {
		const editor = this.editor;
		if (!editor) return null;
		const range = options.range ?? editor.model.selection.getFirstRange();
		if (!range) return null;

		const id = normalizeCommentThreadId(options.id);
		const markerName = commentMarkerName(id);
		let comments: CommentInput[] | undefined;
		if (options.body !== undefined) {
			comments = [
				{ body: options.body, author: options.author ?? this._currentUser(), createdAt: options.createdAt },
			];
		}
		const thread = this._repository.upsertThread({
			id,
			comments,
			createdAt: options.createdAt,
			updatedAt: options.createdAt,
		});

		editor.model.change(writer => {
			if (editor.model.markers.has(markerName)) {
				writer.updateMarker(markerName, { range, affectsData: true });
			} else {
				writer.addMarker(markerName, { range, usingOperation: true, affectsData: true });
			}
		});

		return thread;
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor?.model.selection.getFirstRange());
	}
}
