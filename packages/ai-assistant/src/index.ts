// SPDX-License-Identifier: MIT

export { default as AIAssistant } from './aiassistant.js';
export { default as AICommand } from './aicommand.js';
export type { AICommandParams, AICommandState } from './aicommand.js';
export { default as AIUI } from './aiui.js';
export type { AIUIPanelState } from './aiui.js';

export type { AIAssistantConfig } from './aiconfig.js';

export type { AIAction } from './aiactions.js';
export {
	AI_ACTIONS,
	ACTION_COMPLETE,
	ACTION_REWRITE,
	ACTION_SUMMARIZE,
	ACTION_EXPAND,
	ACTION_FIX_GRAMMAR,
	ACTION_TRANSLATE,
	ACTION_SIMPLIFY,
	ACTION_FORMALIZE,
} from './aiactions.js';

export type {
	AIProvider,
	AIProviderOptions,
	OpenAIProviderConfig,
	AnthropicProviderConfig,
	CustomCompleteFunction,
} from './aiprovider.js';
export {
	OpenAIProvider,
	AnthropicProvider,
	CustomProvider,
} from './aiprovider.js';
