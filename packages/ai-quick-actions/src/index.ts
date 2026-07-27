// SPDX-License-Identifier: MIT

export { default as AiQuickActions } from './aiquickactions.js';
export { default as AiQuickActionsEditing } from './aiquickactionsediting.js';
export { default as AiQuickActionsUI } from './aiquickactionsui.js';
export { default as AiQuickActionCommand } from './aiquickactioncommand.js';
export { default as AiQuickActionsView, type AiQuickActionsAnchor } from './aiquickactionsview.js';
export { AiQuickActionSession } from './session.js';
export { DEFAULT_AI_QUICK_ACTIONS, resolveQuickActions } from './defaultactions.js';
export { diffText } from './diff.js';
export { getRangeText, getSelectionText, rangePath } from './textutils.js';
export { AI_QUICK_ACTION_COMMAND, AI_QUICK_ACTION_PREVIEW_MARKER, AI_QUICK_ACTIONS_COMPONENT } from './constants.js';
export type {
	AiQuickActionDefinition,
	AiQuickActionDiffKind,
	AiQuickActionDiffPart,
	AiQuickActionExecuteOptions,
	AiQuickActionId,
	AiQuickActionPromptContext,
	AiQuickActionSessionSnapshot,
	AiQuickActionSessionState,
	AiQuickActionsConfig,
} from './types.js';
