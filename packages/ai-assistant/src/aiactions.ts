// SPDX-License-Identifier: MIT

/**
 * Descriptor for a single AI writing action.
 *
 * Built-in actions are exported from {@link AI_ACTIONS}. Custom actions can be
 * supplied through the `AIAssistantConfig.actions` array.
 */
export interface AIAction {
	/** Unique machine-readable identifier. */
	readonly id: string;

	/** Human-readable label shown in the action picker UI. */
	readonly label: string;

	/**
	 * Prompt template with `{{selection}}` and `{{language}}` placeholders.
	 *
	 * - `{{selection}}` is replaced with the selected text (or the text
	 *   preceding the cursor for the COMPLETE action).
	 * - `{{language}}` is replaced with the `targetLanguage` parameter
	 *   (relevant for the TRANSLATE action).
	 */
	readonly promptTemplate: string;

	/**
	 * When `true`, the action requires an active, non-collapsed text selection
	 * in the editor. The action will be disabled if no text is selected.
	 */
	readonly requiresSelection: boolean;
}

// ---------------------------------------------------------------------------
// Built-in action definitions
// ---------------------------------------------------------------------------

export const ACTION_COMPLETE: AIAction = {
	id: 'complete',
	label: 'Continue writing',
	promptTemplate:
		'Continue writing naturally from where the text left off. ' +
		'Do not repeat existing text. Here is the text so far:\n\n{{selection}}',
	requiresSelection: false,
};

export const ACTION_REWRITE: AIAction = {
	id: 'rewrite',
	label: 'Rewrite',
	promptTemplate:
		'Rewrite the following text while preserving its meaning. ' +
		'Improve clarity, flow, and word choice:\n\n{{selection}}',
	requiresSelection: true,
};

export const ACTION_SUMMARIZE: AIAction = {
	id: 'summarize',
	label: 'Summarize',
	promptTemplate:
		'Summarize the following text concisely, capturing the key points:\n\n{{selection}}',
	requiresSelection: true,
};

export const ACTION_EXPAND: AIAction = {
	id: 'expand',
	label: 'Expand',
	promptTemplate:
		'Expand the following text with more detail, examples, ' +
		'and explanations while keeping the same tone:\n\n{{selection}}',
	requiresSelection: true,
};

export const ACTION_FIX_GRAMMAR: AIAction = {
	id: 'fixGrammar',
	label: 'Fix grammar & spelling',
	promptTemplate:
		'Fix all grammar, spelling, and punctuation errors in the following text. ' +
		'Do not change the meaning or style. Only output the corrected text:\n\n{{selection}}',
	requiresSelection: true,
};

export const ACTION_TRANSLATE: AIAction = {
	id: 'translate',
	label: 'Translate',
	promptTemplate:
		'Translate the following text into {{language}}. ' +
		'Preserve formatting and tone:\n\n{{selection}}',
	requiresSelection: true,
};

export const ACTION_SIMPLIFY: AIAction = {
	id: 'simplify',
	label: 'Simplify',
	promptTemplate:
		'Simplify the following text so it is easy to understand. ' +
		'Use shorter sentences and simpler words:\n\n{{selection}}',
	requiresSelection: true,
};

export const ACTION_FORMALIZE: AIAction = {
	id: 'formalize',
	label: 'Make more formal',
	promptTemplate:
		'Rewrite the following text in a more formal, professional tone ' +
		'while preserving the original meaning:\n\n{{selection}}',
	requiresSelection: true,
};

/**
 * All built-in AI actions in display order.
 */
export const AI_ACTIONS: readonly AIAction[] = [
	ACTION_COMPLETE,
	ACTION_REWRITE,
	ACTION_SUMMARIZE,
	ACTION_EXPAND,
	ACTION_FIX_GRAMMAR,
	ACTION_TRANSLATE,
	ACTION_SIMPLIFY,
	ACTION_FORMALIZE,
] as const;
