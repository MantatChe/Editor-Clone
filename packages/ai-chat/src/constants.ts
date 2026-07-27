// SPDX-License-Identifier: MIT

import type { AiChatShortcutDefinition } from './types.js';

export const AI_CHAT_SEND_COMMAND = 'aiChatSend';
export const AI_CHAT_INSERT_COMMAND = 'aiChatInsert';
export const AI_CHAT_SHORTCUT_COMMAND = 'aiChatShortcut';
export const AI_CHAT_COMPONENT = 'aiChat';
export const DEFAULT_AI_CHAT_SYSTEM_PROMPT =
	'You are an editorial assistant. Answer clearly and keep formatting instructions concise.';
export const DEFAULT_AI_CHAT_CONTEXT_CHARACTERS = 6000;
export const DEFAULT_AI_CHAT_SHORTCUTS: readonly AiChatShortcutDefinition[] = Object.freeze([
	{
		id: 'outline',
		label: 'Outline this',
		title: 'Create a concise outline from the current document or selected text.',
		prompt: ({ editorContext }) =>
			editorContext.selectedText
				? 'Create a concise outline for the selected text.'
				: 'Create a concise outline for the current document.',
	},
	{
		id: 'improveClarity',
		label: 'Improve clarity',
		title: 'Suggest a clearer version while preserving meaning and tone.',
		prompt: ({ editorContext }) =>
			editorContext.selectedText
				? 'Improve the clarity of the selected text while preserving meaning and tone.'
				: 'Review the current document and suggest clarity improvements while preserving meaning and tone.',
	},
	{
		id: 'translate',
		label: 'Translate',
		title: 'Translate the current document or selection to English.',
		prompt: ({ editorContext }) =>
			editorContext.selectedText
				? 'Translate the selected text to English. Preserve names, links, and technical terms.'
				: 'Translate the current document to English. Preserve names, links, and technical terms.',
	},
]);
