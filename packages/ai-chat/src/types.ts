// SPDX-License-Identifier: MIT

import type { AiGenerateOptions, AiMessage, AiProvider } from '@editor-clone/ai-core';
import type { Editor } from '@editor-clone/core';

export type AiChatMessageRole = Extract<AiMessage['role'], 'system' | 'user' | 'assistant'>;
export type AiChatMessageState = 'complete' | 'streaming' | 'failed';
export type AiChatSessionState = 'idle' | 'streaming' | 'failed';
export type AiChatShortcutId = 'outline' | 'improveClarity' | 'translate' | (string & {});

export interface AiChatMessage {
	readonly id: string;
	readonly role: AiChatMessageRole;
	readonly content: string;
	readonly createdAt: number;
	readonly state: AiChatMessageState;
	readonly error?: unknown;
}

export interface AiChatContextWindowConfig {
	/** Maximum characters from editor data included in each provider request. */
	readonly maxCharacters?: number;
	/** Include the current model selection text when it is non-collapsed. */
	readonly includeSelection?: boolean;
}

export interface AiChatShortcutPromptContext {
	readonly editor: Editor;
	readonly shortcut: AiChatShortcutDefinition;
	readonly editorContext: AiChatEditorContext;
}

export interface AiChatShortcutDefinition {
	readonly id: AiChatShortcutId;
	readonly label: string;
	readonly title?: string;
	readonly ariaLabel?: string;
	readonly prompt: string | ((context: AiChatShortcutPromptContext) => string);
	readonly systemPrompt?: string;
	readonly options?: AiGenerateOptions;
}

export interface AiChatConfig {
	readonly provider?: AiProvider;
	readonly systemPrompt?: string;
	readonly contextWindow?: AiChatContextWindowConfig;
	readonly container?: HTMLElement;
	readonly shortcuts?: readonly AiChatShortcutDefinition[] | false;
	readonly streamOptions?: AiGenerateOptions;
	readonly initialMessages?: readonly AiChatMessage[];
	readonly onChange?: (snapshot: AiChatSessionSnapshot) => void;
}

export interface AiChatSendOptions {
	readonly message?: string;
	readonly provider?: AiProvider;
	readonly systemPrompt?: string;
	readonly options?: AiGenerateOptions;
	readonly contextWindow?: AiChatContextWindowConfig;
}

export interface AiChatInsertOptions {
	readonly messageId?: string;
	readonly text?: string;
}

export interface AiChatShortcutSendOptions {
	readonly shortcutId?: AiChatShortcutId;
	readonly shortcut?: AiChatShortcutDefinition;
	readonly provider?: AiProvider;
	readonly systemPrompt?: string;
	readonly options?: AiGenerateOptions;
	readonly contextWindow?: AiChatContextWindowConfig;
}

export interface AiChatEditorContext {
	readonly data: string;
	readonly selectedText?: string;
	readonly truncated: boolean;
	readonly maxCharacters: number;
}

export interface AiChatPromptBuildContext {
	readonly editor: Editor;
	readonly systemPrompt?: string;
	readonly editorContext: AiChatEditorContext;
	readonly messages: readonly AiChatMessage[];
}

export interface AiChatSessionSnapshot {
	readonly id: string;
	readonly state: AiChatSessionState;
	readonly messages: readonly AiChatMessage[];
	readonly activeAssistantMessageId?: string;
	readonly error?: unknown;
}
