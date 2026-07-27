// SPDX-License-Identifier: MIT

import type { AiGenerateOptions, AiProvider, TextChunk } from '@editor-clone/ai-core';
import type { Editor } from '@editor-clone/core';

export type AiQuickActionId = 'simplify' | 'shorten' | 'expand' | 'fixGrammar' | 'translate' | (string & {});

export type AiQuickActionDiffKind = 'equal' | 'insert' | 'delete';

export interface AiQuickActionDiffPart {
	readonly kind: AiQuickActionDiffKind;
	readonly text: string;
}

export interface AiQuickActionPromptContext {
	readonly editor: Editor;
	readonly action: AiQuickActionDefinition;
	readonly selectedText: string;
	readonly documentText: string;
	readonly language?: string;
}

export interface AiQuickActionDefinition {
	readonly id: AiQuickActionId;
	readonly label: string;
	readonly description?: string;
	readonly prompt: string | ((context: AiQuickActionPromptContext) => string);
	readonly requiresLanguage?: boolean;
}

export interface AiQuickActionsConfig {
	readonly provider?: AiProvider;
	readonly actions?: readonly AiQuickActionDefinition[];
	readonly defaultLanguage?: string;
	readonly container?: HTMLElement;
	readonly streamOptions?: AiGenerateOptions;
}

export interface AiQuickActionExecuteOptions {
	readonly actionId?: AiQuickActionId;
	readonly action?: AiQuickActionDefinition;
	readonly provider?: AiProvider;
	readonly language?: string;
	readonly options?: AiGenerateOptions;
}

export type AiQuickActionSessionState = 'streaming' | 'done' | 'accepted' | 'rejected' | 'failed' | 'cancelled';

export interface AiQuickActionSessionSnapshot {
	readonly id: string;
	readonly actionId: AiQuickActionId;
	readonly state: AiQuickActionSessionState;
	readonly originalText: string;
	readonly replacementText: string;
	readonly diff: readonly AiQuickActionDiffPart[];
	readonly markerName: string;
	readonly error?: unknown;
}

export interface AiQuickActionProviderResult {
	readonly chunks: AsyncIterable<TextChunk>;
}
