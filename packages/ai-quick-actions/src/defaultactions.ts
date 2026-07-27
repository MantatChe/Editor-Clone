// SPDX-License-Identifier: MIT

import type { AiQuickActionDefinition, AiQuickActionPromptContext } from './types.js';

function prompt(instruction: string): (context: AiQuickActionPromptContext) => string {
	return ({ selectedText }) => `${instruction}\n\nText:\n${selectedText}\n\nReturn only the replacement text.`;
}

export const DEFAULT_AI_QUICK_ACTIONS: readonly AiQuickActionDefinition[] = Object.freeze([
	{
		id: 'simplify',
		label: 'Simplify',
		description: 'Make the selected text easier to understand.',
		prompt: prompt('Simplify the selected text while preserving its meaning.'),
	},
	{
		id: 'shorten',
		label: 'Shorten',
		description: 'Make the selected text more concise.',
		prompt: prompt('Shorten the selected text while keeping the essential meaning.'),
	},
	{
		id: 'expand',
		label: 'Expand',
		description: 'Add useful detail to the selected text.',
		prompt: prompt('Expand the selected text with useful detail while keeping the same tone.'),
	},
	{
		id: 'fixGrammar',
		label: 'Fix grammar',
		description: 'Correct grammar, spelling, and punctuation.',
		prompt: prompt('Fix grammar, spelling, and punctuation in the selected text.'),
	},
	{
		id: 'translate',
		label: 'Translate',
		description: 'Translate selected text to the configured target language.',
		requiresLanguage: true,
		prompt: ({ selectedText, language }) =>
			`Translate the selected text to ${language ?? 'the target language'}.\n\nText:\n${selectedText}\n\nReturn only the replacement text.`,
	},
]);

export function resolveQuickActions(
	configured: readonly AiQuickActionDefinition[] | undefined,
): readonly AiQuickActionDefinition[] {
	if (!configured || configured.length === 0) return DEFAULT_AI_QUICK_ACTIONS;
	const byId = new Map<AiQuickActionDefinition['id'], AiQuickActionDefinition>();
	for (const action of [...DEFAULT_AI_QUICK_ACTIONS, ...configured]) byId.set(action.id, action);
	return [...byId.values()];
}
