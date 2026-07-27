// SPDX-License-Identifier: MIT

export const AI_TRANSLATE_RUN_COMMAND = 'aiTranslateRun';
export const AI_TRANSLATE_ACCEPT_COMMAND = 'aiTranslateAccept';
export const AI_TRANSLATE_REJECT_COMMAND = 'aiTranslateReject';

export const DEFAULT_AI_TRANSLATE_TARGET_LANGUAGE = 'English';
export const DEFAULT_AI_TRANSLATE_MAX_SEGMENTS = 200;
export const DEFAULT_AI_TRANSLATE_SYSTEM_PROMPT = [
	'You translate user-owned editor content accurately while preserving meaning, tone, punctuation, and whitespace intent.',
	'Return only the requested JSON. Do not include explanations or markdown fences unless the transport requires them.',
].join(' ');
export const DEFAULT_AI_TRANSLATE_USER = { id: 'ai-translate', name: 'AI Translate' };
