// SPDX-License-Identifier: MIT

import type { AiGenerateOptions, AiProvider } from '@editor-clone/ai-core';
import type { Editor } from '@editor-clone/core';
import type { SuggestionUser } from '@editor-clone/track-changes';
import type { CommentUser } from '@editor-clone/comments';

export type AiReviewCategory = 'grammar' | 'style' | 'clarity' | (string & {});
export type AiReviewSeverity = 'info' | 'low' | 'medium' | 'high';
export type AiReviewIssueStatus = 'pending' | 'accepted' | 'rejected' | 'skipped' | 'failed';
export type AiReviewSessionState = 'idle' | 'running' | 'done' | 'failed';
export type AiReviewUser = SuggestionUser & CommentUser;

export interface AiReviewConfig {
	readonly provider?: AiProvider;
	readonly systemPrompt?: string;
	readonly streamOptions?: AiGenerateOptions;
	readonly maxIssues?: number;
	readonly currentUser?: Partial<AiReviewUser>;
	readonly onChange?: (snapshot: AiReviewSessionSnapshot) => void;
}

export interface AiReviewRunOptions {
	readonly provider?: AiProvider;
	readonly systemPrompt?: string;
	readonly options?: AiGenerateOptions;
	readonly maxIssues?: number;
	readonly currentUser?: Partial<AiReviewUser>;
}

export interface AiReviewResolveOptions {
	readonly issueId?: string;
}

export interface AiReviewIssueInput {
	readonly id?: string;
	readonly category?: AiReviewCategory;
	readonly severity?: AiReviewSeverity;
	readonly originalText: string;
	readonly suggestedText?: string;
	readonly comment?: string;
}

export interface AiReviewIssue extends AiReviewIssueInput {
	readonly id: string;
	readonly category: AiReviewCategory;
	readonly severity: AiReviewSeverity;
	readonly status: AiReviewIssueStatus;
	readonly suggestionIds: readonly string[];
	readonly commentThreadId?: string;
	readonly reason?: string;
}

export interface AiReviewPromptContext {
	readonly editor: Editor;
	readonly data: string;
	readonly maxIssues: number;
	readonly systemPrompt?: string;
}

export interface AiReviewSessionSnapshot {
	readonly id: string;
	readonly state: AiReviewSessionState;
	readonly issues: readonly AiReviewIssue[];
	readonly rawResponse?: string;
	readonly error?: unknown;
}
