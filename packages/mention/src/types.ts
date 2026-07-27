// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';
import type { CommentThread } from '@editor-clone/comments';

export type MentionMarker = '@' | '#' | (string & {});
export type MaybePromise<T> = T | Promise<T>;

export interface MentionItem {
	readonly id: string;
	readonly name?: string;
	/** Alias accepted by some mention feeds for the rendered mention label. */
	readonly text?: string;
	readonly marker?: MentionMarker;
	/** Plain text to insert instead of creating a final mention object. */
	readonly insertText?: string;
	readonly userId?: string;
	readonly description?: string;
	readonly payload?: unknown;
}

export interface NormalizedMention extends MentionItem {
	readonly id: string;
	readonly name: string;
	readonly marker: MentionMarker;
}

export type MentionFeed = (query: string, marker: MentionMarker) => MaybePromise<readonly MentionItem[]>;

export type ItemRenderer = (item: MentionItem) => HTMLElement | string;

export interface MentionFeedDefinition {
	readonly marker: MentionMarker;
	readonly feed: MentionFeed | readonly MentionItem[];
	readonly itemRenderer?: ItemRenderer;
	readonly minimumCharacters?: number;
	/** Per-feed cap for rendered autocomplete rows. Alias kept for Reference Editor-compatible configuration. */
	readonly dropdownLimit?: number;
	readonly limit?: number;
}

export interface MentionConfig {
	readonly enabled?: boolean;
	readonly trigger?: boolean;
	readonly feeds?: readonly MentionFeedDefinition[];
	readonly collaboration?: MentionCollaborationConfig;
	/** Called after a mention object is inserted through the command or contextual dropdown. */
	readonly onInsert?: (result: MentionInsertResult) => void;
	/** Alias for integrations that name the hook after the completed action. */
	readonly onInserted?: (result: MentionInsertResult) => void;
	/** Called when a contextual dropdown item is selected before it is inserted. */
	readonly onSelect?: (item: NormalizedMention) => void;
	/** Alias for integrations that name the hook after the selected action. */
	readonly onSelected?: (item: NormalizedMention) => void;
}

export interface MentionInsertOptions {
	readonly item?: MentionItem;
	readonly mention?: string | MentionItem;
	readonly marker?: MentionMarker;
	/** Plain text to insert instead of creating a final mention object. */
	readonly insertText?: string;
	readonly replaceFrom?: number;
	readonly replaceTo?: number;
	readonly range?: model.Range;
}

export interface MentionInsertResult {
	readonly mention: NormalizedMention;
	readonly range: model.Range;
}

export interface MentionNotification {
	readonly mention: NormalizedMention;
	readonly threadId: string;
	readonly thread: CommentThread | null;
	readonly range: model.Range;
}

export interface MentionCollaborationConfig {
	readonly enabled?: boolean;
	readonly createThread?: boolean;
	readonly notifyMarkers?: readonly MentionMarker[];
	readonly commentBody?: string | ((mention: NormalizedMention) => string);
	readonly threadId?: string | ((mention: NormalizedMention) => string);
	readonly shouldNotify?: (mention: NormalizedMention) => boolean;
	readonly onNotify?: (notification: MentionNotification) => void;
}
