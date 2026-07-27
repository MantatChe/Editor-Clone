// SPDX-License-Identifier: MIT

import type { AiMessage } from '@editor-clone/ai-core';
import { DEFAULT_AI_TRANSLATE_SYSTEM_PROMPT } from './constants.js';
import type { AiTranslatePromptContext } from './types.js';

export function buildAiTranslatePrompt(context: AiTranslatePromptContext): readonly AiMessage[] {
	const systemPrompt = context.systemPrompt?.trim() || DEFAULT_AI_TRANSLATE_SYSTEM_PROMPT;
	const sourceLanguage = context.sourceLanguage?.trim() || 'auto-detect';
	const segments = context.segments.map(segment => ({ id: segment.id, text: segment.text }));
	return [
		{ role: 'system', content: systemPrompt },
		{
			role: 'user',
			content: [
				'Translate the provided editor text segments.',
				`Source language: ${sourceLanguage}.`,
				`Target language: ${context.targetLanguage}.`,
				'Preserve meaning, tone, numbers, named entities, leading/trailing whitespace, and punctuation where natural.',
				'Do not translate markup. Segment ids are stable anchors used by the editor.',
				'Return only JSON in this exact shape:',
				'{"translations":[{"id":"segment id","translatedText":"translated text"}]}',
				'Document HTML for context:',
				context.data || '(empty document)',
				'Text segments to translate:',
				JSON.stringify(segments),
			].join('\n'),
		},
	];
}
