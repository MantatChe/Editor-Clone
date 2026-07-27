// SPDX-License-Identifier: MIT

export interface CommentUser {
	readonly id: string;
	readonly name: string;
	readonly color?: string;
}

export interface CommentEntry {
	readonly id: string;
	readonly author: CommentUser;
	readonly body: string;
	readonly createdAt: string;
}

export interface CommentThread {
	readonly id: string;
	readonly comments: readonly CommentEntry[];
	readonly resolved: boolean;
	readonly createdAt: string;
	readonly updatedAt: string;
}

export interface CommentsThreadTemplateHelpers {
	readonly formatTime: (isoDate: string) => string;
}

export type CommentsThreadTemplate = (
	thread: CommentThread,
	helpers: CommentsThreadTemplateHelpers,
) => HTMLElement | null | undefined;

export interface AddCommentEventData {
	readonly thread: CommentThread;
	readonly comment: CommentEntry;
	readonly isFromAdapter: boolean;
}

export interface CommentInput {
	readonly id?: string;
	readonly author?: Partial<CommentUser>;
	readonly body: string;
	readonly createdAt?: string;
}

export interface CommentThreadInput {
	readonly id?: string;
	readonly comments?: readonly CommentInput[];
	readonly resolved?: boolean;
	readonly createdAt?: string;
	readonly updatedAt?: string;
}

export interface SerializedCommentThread {
	readonly id: string;
	readonly comments?: readonly CommentInput[];
	readonly resolved?: boolean;
	readonly createdAt?: string;
	readonly updatedAt?: string;
}

export interface CommentsContainerRef {
	readonly current?: HTMLElement | null;
}

export type CommentsContainerTarget = HTMLElement | CommentsContainerRef | (() => HTMLElement | null | undefined) | null;

export interface CommentsConfig {
	readonly container?: CommentsContainerTarget;
	readonly sidebar?: {
		readonly container?: CommentsContainerTarget;
		readonly threadTemplate?: CommentsThreadTemplate;
	};
	readonly currentUser?: Partial<CommentUser>;
	readonly onChange?: (threads: readonly CommentThread[]) => void;
	readonly threadTemplate?: CommentsThreadTemplate;
}
