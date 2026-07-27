// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { CommentsRepository } from '../commentsrepository.js';
import type { CommentThread } from '../types.js';

export interface ResolveCommentThreadCommandOptions {
	readonly threadId: string;
	readonly resolved?: boolean;
}

export default class ResolveCommentThreadCommand extends Command {
	constructor(private readonly _repository: CommentsRepository) {
		super();
	}

	override execute(options: ResolveCommentThreadCommandOptions): CommentThread | null {
		if (!options.threadId) return null;
		return this._repository.resolve(options.threadId, options.resolved ?? true);
	}
}
