// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import type { MentionConfig, MentionFeedDefinition } from './types.js';

export function readMentionConfig(editor: Editor): Required<Pick<MentionConfig, 'enabled' | 'trigger'>> & {
	readonly feeds: readonly MentionFeedDefinition[];
	readonly collaboration: MentionConfig['collaboration'];
	readonly onInsert: MentionConfig['onInsert'];
	readonly onInserted: MentionConfig['onInserted'];
	readonly onSelect: MentionConfig['onSelect'];
	readonly onSelected: MentionConfig['onSelected'];
} {
	const raw = editor.config.get('mention');
	const config = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as MentionConfig) : {};
	return {
		enabled: config.enabled !== false,
		trigger: config.trigger !== false,
		feeds: config.feeds ?? [],
		collaboration: config.collaboration,
		onInsert: config.onInsert,
		onInserted: config.onInserted,
		onSelect: config.onSelect,
		onSelected: config.onSelected,
	};
}
