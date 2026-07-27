// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

export interface CodeBlockCopyButtonConfig {
	/** Enables the non-serializing editing-view copy button. Defaults to true. */
	readonly enabled?: boolean;
	/** Prepends the code block title to copied text when a title exists. Defaults to false. */
	readonly includeTitle?: boolean;
}

export interface CodeBlockMetadataConfig {
	readonly copy?: CodeBlockCopyButtonConfig;
}

export interface CodeBlockMetadataOptions {
	readonly copyEnabled: boolean;
	readonly copyIncludeTitle: boolean;
}

export const DEFAULT_CODE_BLOCK_METADATA_CONFIG: CodeBlockMetadataConfig = Object.freeze({
	copy: Object.freeze({
		enabled: true,
		includeTitle: false,
	}),
});

/** Reads normalized code block metadata options from editor config. */
export function readCodeBlockMetadataOptions(editor: Editor): CodeBlockMetadataOptions {
	const raw = editor.config.get('codeBlock.metadata');
	const record = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
	const copy =
		record.copy && typeof record.copy === 'object' && !Array.isArray(record.copy)
			? (record.copy as Record<string, unknown>)
			: {};
	return {
		copyEnabled: copy.enabled !== false,
		copyIncludeTitle: copy.includeTitle === true,
	};
}
