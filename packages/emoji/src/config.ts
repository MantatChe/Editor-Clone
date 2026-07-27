// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

export interface EmojiConfig {
	readonly enabled?: boolean;
	readonly colonTrigger?: boolean;
	readonly definitions?: unknown;
	readonly definitionsUrl?: string;
	readonly definitionsUrlBase?: string;
}

export function isEmojiEnabled(config: unknown): boolean {
	if (!config || typeof config !== 'object' || Array.isArray(config)) return true;
	return (config as EmojiConfig).enabled !== false;
}

export function isColonTriggerEnabled(config: unknown): boolean {
	if (!config || typeof config !== 'object' || Array.isArray(config)) return true;
	return (config as EmojiConfig).colonTrigger !== false;
}

export function readEmojiConfig(editor: Editor): {
	readonly enabled: boolean;
	readonly colonTrigger: boolean;
	readonly definitions?: unknown;
	readonly definitionsUrl?: string;
	readonly definitionsUrlBase?: string;
} {
	const config = editor.config.get('emoji');
	const objectConfig = config && typeof config === 'object' && !Array.isArray(config) ? (config as EmojiConfig) : {};
	return {
		enabled: isEmojiEnabled(config),
		colonTrigger: isColonTriggerEnabled(config),
		definitions: objectConfig.definitions,
		definitionsUrl: objectConfig.definitionsUrl,
		definitionsUrlBase: objectConfig.definitionsUrlBase,
	};
}
