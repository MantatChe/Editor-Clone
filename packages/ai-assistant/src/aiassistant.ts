// SPDX-License-Identifier: MIT

import { Plugin, type PluginConstructor } from '@editor-clone/core';
import AICommand from './aicommand.js';
import AIUI from './aiui.js';

/**
 * The AI assistant plugin — entry point for AI-powered writing assistance.
 *
 * Registers the `'ai'` command ({@link AICommand}) and the {@link AIUI}
 * plugin dependency. Configure it through the editor's `aiAssistant` config
 * key (see {@link AIAssistantConfig}).
 *
 * @example
 * ```ts
 * import { AIAssistant, OpenAIProvider } from '@editor-clone/ai-assistant';
 *
 * ClassicEditor.create(element, {
 *   plugins: [AIAssistant, /* ... *\/],
 *   aiAssistant: {
 *     provider: new OpenAIProvider({ apiKey: 'sk-...' }),
 *   },
 * });
 * ```
 */
export default class AIAssistant extends Plugin {
	static override readonly pluginName = 'AIAssistant';
	static override readonly requires: ReadonlyArray<PluginConstructor> = [AIUI];

	override init(): void {
		const command = new AICommand();
		this.editor.addCommand('ai', command);
	}

	override destroy(): void | Promise<void> {
		return super.destroy();
	}
}
