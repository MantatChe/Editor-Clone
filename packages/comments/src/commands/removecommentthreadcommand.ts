// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { CommentsRepository } from '../commentsrepository.js';
import { commentMarkerName } from '../commentutils.js';

export interface RemoveCommentThreadCommandOptions {
	readonly threadId: string;
}

export default class RemoveCommentThreadCommand extends Command {
	constructor(private readonly _repository: CommentsRepository) {
		super();
	}

	override execute(options: RemoveCommentThreadCommandOptions): boolean {
		const editor = this.editor;
		if (!editor || !options.threadId) return false;
		const markerName = commentMarkerName(options.threadId);
		editor.model.change(writer => writer.removeMarker(markerName));
		return this._repository.remove(options.threadId);
	}
}
