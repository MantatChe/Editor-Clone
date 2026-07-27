// SPDX-License-Identifier: MIT

export { default as AiChat } from './aichat.js';
export { default as AiChatEditing } from './aichatediting.js';
export { default as AiChatUI } from './aichatui.js';
export { default as AiChatView } from './aichatview.js';
export { default as AiChatSendCommand } from './aichatsendcommand.js';
export { default as AiChatInsertCommand } from './aichatinsertcommand.js';
export { AiChatShortcutCommand, resolveAiChatShortcuts, renderAiChatShortcutPrompt } from './shortcuts/index.js';
export { AiChatSession } from './aichatsession.js';
export { buildEditorContext, getSelectionText } from './context.js';
export { buildAiChatPrompt, cloneMessagesForPrompt } from './prompt.js';
export { insertAssistantTextAtSelection, responseTextToSafeHtml } from './safeinsert.js';
export {
	AI_CHAT_COMPONENT,
	AI_CHAT_INSERT_COMMAND,
	AI_CHAT_SEND_COMMAND,
	AI_CHAT_SHORTCUT_COMMAND,
	DEFAULT_AI_CHAT_CONTEXT_CHARACTERS,
	DEFAULT_AI_CHAT_SHORTCUTS,
	DEFAULT_AI_CHAT_SYSTEM_PROMPT,
} from './constants.js';
export type {
	AiChatConfig,
	AiChatContextWindowConfig,
	AiChatEditorContext,
	AiChatInsertOptions,
	AiChatMessage,
	AiChatMessageRole,
	AiChatMessageState,
	AiChatPromptBuildContext,
	AiChatSendOptions,
	AiChatSessionSnapshot,
	AiChatSessionState,
	AiChatShortcutDefinition,
	AiChatShortcutId,
	AiChatShortcutPromptContext,
	AiChatShortcutSendOptions,
} from './types.js';
export type { AiChatInsertEvent, AiChatSendEvent, AiChatShortcutEvent, AiChatViewOptions } from './aichatview.js';
