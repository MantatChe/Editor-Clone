// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';

export type CommandPaletteGroup =
	| 'Formatting'
	| 'Block conversion'
	| 'Insertion'
	| 'Navigation'
	| 'History'
	| 'Table'
	| 'Plugin'
	| string;

export interface CommandPaletteActionDefinition {
	readonly id: string;
	readonly label: string;
	readonly group?: CommandPaletteGroup;
	readonly keywords?: readonly string[];
	readonly feature?: string;
	readonly priority?: number;
	readonly commandName?: string;
	readonly commandArgs?: readonly unknown[];
	readonly isEnabled?: (editor: Editor) => boolean;
	readonly execute?: (editor: Editor) => unknown;
}

export interface CommandPaletteResolvedAction {
	readonly id: string;
	readonly label: string;
	readonly group: CommandPaletteGroup;
	readonly keywords: readonly string[];
	readonly feature?: string;
	readonly priority: number;
	readonly isEnabled: boolean;
	execute(): unknown;
}

export interface CommandPaletteSearchResult {
	readonly action: CommandPaletteResolvedAction;
	readonly score: number;
}

export interface CommandPaletteConfig {
	readonly enabled?: boolean;
	readonly container?: HTMLElement | null;
	readonly maxResults?: number;
	readonly featureFlags?: Readonly<Record<string, boolean>>;
	readonly actions?: readonly CommandPaletteActionDefinition[];
}

export type CommandPaletteConfigInput = CommandPaletteConfig | false | null | undefined;

export interface CommandPaletteViewState {
	readonly query: string;
	readonly activeId: string | null;
	readonly resultCount: number;
}
