// SPDX-License-Identifier: MIT

export { default as Mention } from './mention.js';
export { default as MentionEditing } from './mentionediting.js';
export { default as MentionCommand } from './commands/mentioncommand.js';
export { default as MentionSuggestionsView } from './mentionsuggestionsview.js';
export { DomWrapperView, MentionListItemView, MentionView, MentionsView } from './mentionviews.js';
export { default as MentionCollaboration } from './collab/mentioncollaboration.js';
export {
	DEFAULT_MENTION_MARKERS,
	DEFAULT_MENTION_RESULT_LIMIT,
	MENTION_ATTRIBUTE,
	MENTION_CLASS,
	MENTION_COMMAND,
	MENTION_COMPONENT,
	MENTION_ID_ATTR,
	MENTION_MARKER_ATTR,
	MENTION_MODEL,
	MENTION_NAME_ATTR,
	MENTION_USER_ID_ATTR,
	MENTION_VIEW,
} from './constants.js';
export {
	filterStaticMentionItems,
	limitMentionItems,
	matchMentionQuery,
	mentionFromModelValue,
	mentionLabel,
	mentionThreadId,
	normalizeMentionId,
	normalizeMentionItem,
	normalizeMentionName,
	shouldSearchFeed,
	textContainsMentionMarker,
} from './mentionutils.js';
export { readMentionConfig } from './config.js';
export { collectTextBeforePosition } from './textutils.js';
export type {
	MaybePromise,
	MentionCollaborationConfig,
	MentionConfig,
	ItemRenderer,
	MentionFeed,
	MentionFeedDefinition,
	MentionInsertOptions,
	MentionInsertResult,
	MentionItem,
	MentionMarker,
	MentionNotification,
	NormalizedMention,
} from './types.js';
export type { MentionFeedObjectItem } from './mentionviews.js';
export type { MentionQueryMatch } from './mentionutils.js';
