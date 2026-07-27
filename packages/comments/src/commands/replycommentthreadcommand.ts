// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { CommentsRepository } from '../commentsrepository.js';
import type { CommentThread, CommentUser } from '../types.js';

export interface ReplyCommentThreadCommandOptions {
	readonly threadId: string;
	readonly body: string;
	readonly author?: Partial<CommentUser>;
	readonly createdAt?: string;
}

export default class ReplyCommentThreadCommand extends Command {
	constructor(
		private readonly _repository: CommentsRepository,
		private readonly _currentUser: () => Partial<CommentUser> | undefined,
	) {
		super();
	}

	override execute(options: ReplyCommentThreadCommandOptions): CommentThread | null {
		if (!options.threadId || options.body === undefined) return null;
		return this._repository.reply(options.threadId, {
			body: options.body,
			author: options.author ?? this._currentUser(),
			createdAt: options.createdAt,
		});
	}
}
