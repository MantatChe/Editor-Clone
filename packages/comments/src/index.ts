// SPDX-License-Identifier: MIT

export { default as Comments } from './comments.js';
export { default as CommentsEditing } from './commentsediting.js';
export { default as CommentsUI } from './commentsui.js';
export { CommentsRepository } from './commentsrepository.js';
export { default as CommentsSidebarView } from './commentssidebarview.js';
export { default as CommentsDataProcessor } from './commentsdataprocessor.js';
export {
	default as AddCommentThreadCommand,
	type AddCommentThreadCommandOptions,
} from './commands/addcommentthreadcommand.js';
export {
	default as ReplyCommentThreadCommand,
	type ReplyCommentThreadCommandOptions,
} from './commands/replycommentthreadcommand.js';
export {
	default as ResolveCommentThreadCommand,
	type ResolveCommentThreadCommandOptions,
} from './commands/resolvecommentthreadcommand.js';
export {
	default as RemoveCommentThreadCommand,
	type RemoveCommentThreadCommandOptions,
} from './commands/removecommentthreadcommand.js';
export {
	COMMENT_BOUNDARY_CLASS,
	COMMENT_END_TAG,
	COMMENT_MARKER_MODEL,
	COMMENT_MARKER_PREFIX,
	COMMENT_START_TAG,
	COMMENT_THREAD_DATA_ATTR,
	COMMENT_THREAD_ID_ATTR,
	COMMENT_UNSAVED_ATTR,
	COMMENTS_SIDEBAR_COMPONENT,
} from './constants.js';
export {
	commentMarkerName,
	extractSerializedCommentThreads,
	injectCommentMarkerAttributes,
	isCommentMarkerName,
	normalizeCommentThreadId,
	parseSerializedCommentThread,
	serializeCommentThread,
	stripInternalCommentMarkerAttributes,
	threadIdFromCommentMarkerName,
} from './commentutils.js';
export type {
	AddCommentEventData,
	CommentEntry,
	CommentInput,
	CommentThread,
	CommentThreadInput,
	CommentsConfig,
	CommentUser,
	CommentsThreadTemplate,
	CommentsThreadTemplateHelpers,
	SerializedCommentThread,
} from './types.js';
export type {
	CommentsSidebarReplyEvent,
	CommentsSidebarResolveEvent,
	CommentsSidebarViewOptions,
} from './commentssidebarview.js';
