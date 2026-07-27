// SPDX-License-Identifier: MIT

import { DEFAULT_AI_CHAT_SHORTCUTS } from '../constants.js';
import type { AiChatShortcutDefinition } from '../types.js';

export function resolveAiChatShortcuts(
	configured: readonly AiChatShortcutDefinition[] | false | undefined,
): readonly AiChatShortcutDefinition[] {
	if (configured === false) return [];
	const source = configured ?? DEFAULT_AI_CHAT_SHORTCUTS;
	if (source.length === 0) return [];
	const seen = new Set<string>();
	return source.map(shortcut => normalizeShortcut(shortcut, seen));
}

function normalizeShortcut(shortcut: AiChatShortcutDefinition, seen: Set<string>): AiChatShortcutDefinition {
	const id = shortcut.id?.trim();
	const label = shortcut.label?.trim();
	if (!id) throw new Error('AI chat shortcut requires a non-empty id');
	if (!label) throw new Error(`AI chat shortcut ${id} requires a non-empty label`);
	if (typeof shortcut.prompt !== 'string' && typeof shortcut.prompt !== 'function') {
		throw new Error(`AI chat shortcut ${id} requires a prompt template`);
	}
	if (seen.has(id)) throw new Error(`Duplicate AI chat shortcut id: ${id}`);
	seen.add(id);
	return {
		...shortcut,
		id,
		label,
		title: shortcut.title?.trim() || undefined,
		ariaLabel: shortcut.ariaLabel?.trim() || undefined,
	};
}
