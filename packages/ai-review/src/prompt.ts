// SPDX-License-Identifier: MIT

import type { AiMessage } from '@editor-clone/ai-core';
import { DEFAULT_AI_REVIEW_SYSTEM_PROMPT } from './constants.js';
import type { AiReviewPromptContext } from './types.js';

export function buildAiReviewPrompt(context: AiReviewPromptContext): readonly AiMessage[] {
	const systemPrompt = context.systemPrompt?.trim() || DEFAULT_AI_REVIEW_SYSTEM_PROMPT;
	return [
		{ role: 'system', content: systemPrompt },
		{
			role: 'user',
			content: [
				'Review the current editor document for grammar, style, and clarity issues.',
				`Return at most ${context.maxIssues} issues.`,
				'Return only JSON in this exact shape:',
				'{"issues":[{"category":"grammar|style|clarity","severity":"info|low|medium|high","originalText":"exact text from the document","suggestedText":"replacement text","comment":"short rationale"}]}',
				'Use exact plain-text substrings for originalText so the editor can anchor the review.',
				'Document HTML:',
				context.data,
			].join('\n'),
		},
	];
}
