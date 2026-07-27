// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { CommentsEditing } from '@editor-clone/comments';
import { readMentionConfig } from '../config.js';
import MentionEditing from '../mentionediting.js';
import { mentionLabel, mentionThreadId } from '../mentionutils.js';
import type { MentionCollaborationConfig, MentionInsertResult, MentionMarker, MentionNotification } from '../types.js';

const DEFAULT_NOTIFY_MARKERS: readonly MentionMarker[] = ['@'];

/** Bridges inserted user mentions into comment-thread notifications. */
export default class MentionCollaboration extends Plugin {
	static override readonly pluginName = 'MentionCollaboration';
	static override readonly requires = [MentionEditing, CommentsEditing];

	private _config: MentionCollaborationConfig = {};

	override afterInit(): void {
		const mentionEditing = this.editor.plugins.get(MentionEditing) as MentionEditing | undefined;
		if (!mentionEditing) return;
		const mentionConfig = readMentionConfig(this.editor);
		this._config = mentionConfig.collaboration ?? {};
		if (this._config.enabled === false) return;
		this.listenTo(mentionEditing, 'mention:inserted', (_info, result) => {
			this._handleMentionInserted(result as MentionInsertResult);
		});
	}

	private _handleMentionInserted(result: MentionInsertResult): void {
		const { mention, range } = result;
		if (!this._shouldNotify(mention.marker)) return;
		if (this._config.shouldNotify && !this._config.shouldNotify(mention)) return;

		const threadId = resolveThreadId(this._config, mention);
		let thread: MentionNotification['thread'] = null;
		if (this._config.createThread !== false) {
			thread = this.editor.execute('addCommentThread', {
				id: threadId,
				body: resolveCommentBody(this._config, mention),
				range,
			}) as MentionNotification['thread'];
		}

		this._config.onNotify?.({ mention, threadId, thread, range });
	}

	private _shouldNotify(marker: MentionMarker): boolean {
		const markers = this._config.notifyMarkers ?? DEFAULT_NOTIFY_MARKERS;
		return markers.includes(marker);
	}
}

function resolveThreadId(config: MentionCollaborationConfig, mention: MentionInsertResult['mention']): string {
	if (typeof config.threadId === 'function') return config.threadId(mention);
	if (typeof config.threadId === 'string' && config.threadId.trim()) return config.threadId.trim();
	return mentionThreadId(mention);
}

function resolveCommentBody(config: MentionCollaborationConfig, mention: MentionInsertResult['mention']): string {
	if (typeof config.commentBody === 'function') return config.commentBody(mention);
	if (typeof config.commentBody === 'string') return config.commentBody;
	return `Mention notification for ${mentionLabel(mention)}`;
}
