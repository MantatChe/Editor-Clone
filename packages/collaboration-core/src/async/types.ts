// SPDX-License-Identifier: MIT

export const ASYNC_COLLABORATION_SCHEMA_VERSION = 1;
export const ASYNC_COLLABORATION_TAG = 'editor-async-collaboration';
export const ASYNC_COLLABORATION_STATE_ATTR = 'data-state';

export interface AsyncCollaborationUser {
	readonly id: string;
	readonly name?: string;
	readonly color?: string;
}

export interface AsyncCommentEntry {
	readonly id?: string;
	readonly author?: Partial<AsyncCollaborationUser>;
	readonly body: string;
	readonly createdAt?: string;
}

export interface AsyncCommentThread {
	readonly id: string;
	readonly comments?: readonly AsyncCommentEntry[];
	readonly resolved?: boolean;
	readonly createdAt?: string;
	readonly updatedAt?: string;
}

export type AsyncSuggestionType = 'insertion' | 'deletion';
export type AsyncSuggestionStatus = 'pending' | 'accepted' | 'rejected';

export interface AsyncSuggestion {
	readonly id: string;
	readonly type: AsyncSuggestionType;
	readonly status?: AsyncSuggestionStatus;
	readonly author?: Partial<AsyncCollaborationUser>;
	readonly createdAt?: string;
	readonly updatedAt?: string;
	readonly originalText?: string;
	readonly proposedText?: string;
	readonly conflictsWith?: readonly string[];
	readonly resolution?: string;
}

export interface AsyncRevision {
	readonly id: string;
	readonly name?: string;
	readonly data: string;
	readonly author?: Partial<AsyncCollaborationUser>;
	readonly createdAt?: string;
	readonly updatedAt?: string;
	readonly automatic?: boolean;
	readonly reason?: string;
}

export interface AsyncCollaborationState {
	readonly schemaVersion?: typeof ASYNC_COLLABORATION_SCHEMA_VERSION;
	readonly documentId?: string;
	readonly clientId?: string;
	readonly baseVersion?: number;
	readonly savedAt?: string;
	readonly comments?: readonly AsyncCommentThread[];
	readonly suggestions?: readonly AsyncSuggestion[];
	readonly revisions?: readonly AsyncRevision[];
}

export interface NormalizedAsyncCollaborationState extends AsyncCollaborationState {
	readonly schemaVersion: typeof ASYNC_COLLABORATION_SCHEMA_VERSION;
	readonly comments: readonly AsyncCommentThread[];
	readonly suggestions: readonly AsyncSuggestion[];
	readonly revisions: readonly AsyncRevision[];
}

export type AsyncCollaborationConflictKind = 'revision-id-conflict' | 'document-id-conflict' | 'invalid-envelope';

export interface AsyncCollaborationConflict {
	readonly kind: AsyncCollaborationConflictKind;
	readonly id?: string;
	readonly message: string;
}

export interface AsyncCollaborationEnvelopeError {
	readonly index: number;
	readonly message: string;
}

export interface AsyncCollaborationExtractionResult {
	readonly data: string;
	readonly states: readonly NormalizedAsyncCollaborationState[];
	readonly errors: readonly AsyncCollaborationEnvelopeError[];
}

export interface AsyncCollaborationLoadResult {
	readonly data: string;
	readonly state: NormalizedAsyncCollaborationState;
	readonly embeddedStates: readonly NormalizedAsyncCollaborationState[];
	readonly errors: readonly AsyncCollaborationEnvelopeError[];
	readonly conflicts: readonly AsyncCollaborationConflict[];
}

export interface AsyncCollaborationMergeResult extends AsyncCollaborationLoadResult {
	readonly primaryData: string;
	readonly incomingData: string;
}

export interface AsyncCollaborationSaveOptions {
	readonly now?: () => Date;
	readonly placement?: 'append' | 'body-end';
}
