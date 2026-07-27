// SPDX-License-Identifier: MIT

import type { AiReviewUser } from './types.js';

export const AI_REVIEW_RUN_COMMAND = 'aiReviewRun';
export const AI_REVIEW_ACCEPT_COMMAND = 'aiReviewAccept';
export const AI_REVIEW_REJECT_COMMAND = 'aiReviewReject';
export const DEFAULT_AI_REVIEW_SYSTEM_PROMPT =
	'You are an editorial reviewer. Return only JSON with grammar, style, and clarity issues.';
export const DEFAULT_AI_REVIEW_MAX_ISSUES = 20;
export const DEFAULT_AI_REVIEW_USER: AiReviewUser = Object.freeze({
	id: 'ai-review',
	name: 'AI Review',
	color: '#6d28d9',
});
