// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import type { AiChatEditorContext, AiChatShortcutDefinition } from '../types.js';

const TEMPLATE_TOKEN = /\{\{\s*(content|data|selection|selectedText|shortcutId|shortcutLabel)\s*\}\}/gu;

export function renderAiChatShortcutPrompt(options: {
	readonly editor: Editor;
	readonly shortcut: AiChatShortcutDefinition;
	readonly editorContext: AiChatEditorContext;
}): string {
	const { editor, shortcut, editorContext } = options;
	const prompt = shortcut.prompt;
	const rendered =
		typeof prompt === 'function'
			? prompt({ editor, shortcut, editorContext })
			: prompt.replace(TEMPLATE_TOKEN, (_match, token: string) =>
					resolveTemplateToken(token, shortcut, editorContext),
				);
	const trimmed = rendered.trim();
	if (!trimmed) throw new Error(`AI chat shortcut ${shortcut.id} resolved to an empty prompt`);
	return trimmed;
}

function resolveTemplateToken(
	token: string,
	shortcut: AiChatShortcutDefinition,
	editorContext: AiChatEditorContext,
): string {
	switch (token) {
		case 'content':
		case 'data':
			return editorContext.data;
		case 'selection':
		case 'selectedText':
			return editorContext.selectedText ?? '';
		case 'shortcutId':
			return shortcut.id;
		case 'shortcutLabel':
			return shortcut.label;
		default:
			return '';
	}
}
