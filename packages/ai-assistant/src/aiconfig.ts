// SPDX-License-Identifier: MIT

import type { AIAction } from './aiactions.js';
import type { AIProvider } from './aiprovider.js';

/**
 * Configuration for the AI assistant plugin.
 *
 * Passed under the `aiAssistant` key in the editor config:
 * ```ts
 * ClassicEditor.create(element, {
 *   aiAssistant: {
 *     provider: new OpenAIProvider({ apiKey: '...' }),
 *     actions: AI_ACTIONS,
 *   }
 * });
 * ```
 */
export interface AIAssistantConfig {
	/**
	 * The AI provider used to generate completions.
	 * Must implement the {@link AIProvider} interface.
	 */
	readonly provider: AIProvider;

	/**
	 * Actions available in the action picker. Defaults to the built-in
	 * {@link AI_ACTIONS} list. Custom actions can be appended or used
	 * exclusively.
	 */
	readonly actions?: readonly AIAction[];

	/**
	 * Keyboard shortcut to open the AI action picker.
	 * Uses the Reference Editor keystroke notation (e.g. `'Ctrl+Space'`, `'Ctrl+/'`).
	 *
	 * @default 'Ctrl+/'
	 */
	readonly shortcut?: string;

	/**
	 * Maximum token count forwarded to the provider. Individual actions may
	 * override this in the future.
	 *
	 * @default 1024
	 */
	readonly maxTokens?: number;
}
