// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';
import { DEFAULT_AI_CHAT_CONTEXT_CHARACTERS } from './constants.js';
import type { AiChatContextWindowConfig, AiChatEditorContext } from './types.js';

export function buildEditorContext(editor: Editor, config: AiChatContextWindowConfig = {}): AiChatEditorContext {
	const maxCharacters = Math.max(0, config.maxCharacters ?? DEFAULT_AI_CHAT_CONTEXT_CHARACTERS);
	const fullData = editor.getData();
	const selectedText = config.includeSelection === false ? undefined : getSelectionText(editor.model.selection);
	if (fullData.length <= maxCharacters) {
		return { data: fullData, selectedText, truncated: false, maxCharacters };
	}
	return {
		data: fullData.slice(Math.max(0, fullData.length - maxCharacters)),
		selectedText,
		truncated: true,
		maxCharacters,
	};
}

export function getSelectionText(selection: model.Selection): string | undefined {
	const range = selection.getFirstRange();
	if (!range || range.isCollapsed) return undefined;
	let text = '';
	for (const step of range.getWalker()) {
		if (step.type === 'text') text += step.item.data;
	}
	return text || undefined;
}
