// SPDX-License-Identifier: MIT

import type { AiMessage, AiPrompt } from './types.js';

export function normalizePromptMessages(prompt: AiPrompt): readonly AiMessage[] {
	if (typeof prompt === 'string') return [{ role: 'user', content: prompt }];
	return prompt.map(message => ({
		role: message.role,
		content: message.content,
		name: message.name,
		metadata: message.metadata,
	}));
}

export function promptToText(prompt: AiPrompt): string {
	if (typeof prompt === 'string') return prompt;
	return prompt.map(message => `${message.role}: ${message.content}`).join('\n');
}

export function mergeSystemPrompt(systemPrompt: string | undefined, prompt: AiPrompt): readonly AiMessage[] {
	const messages = normalizePromptMessages(prompt);
	if (!systemPrompt?.trim()) return messages;
	return [{ role: 'system', content: systemPrompt.trim() }, ...messages];
}
