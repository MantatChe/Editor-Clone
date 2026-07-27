// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import type { AIAction } from './aiactions.js';
import type { AIAssistantConfig } from './aiconfig.js';
import type { AIProviderOptions } from './aiprovider.js';
import { AI_ACTIONS } from './aiactions.js';

/**
 * Parameters accepted by {@link AICommand.execute}.
 */
export interface AICommandParams {
	/** The id of the {@link AIAction} to run (e.g. `'complete'`, `'rewrite'`). */
	action: string;

	/** Target language for the `translate` action. */
	targetLanguage?: string;

	/** Free-form prompt that overrides the action template. */
	customPrompt?: string;
}

/**
 * Generation state exposed as observable properties on the command.
 */
export interface AICommandState {
	/** `true` while the provider is streaming tokens. */
	isGenerating: boolean;
	/** Accumulated ghost-text preview before the user accepts. */
	previewText: string;
}

/**
 * Editor command that orchestrates AI text generation.
 *
 * 1. Resolves the requested {@link AIAction} from config.
 * 2. Gathers the selected text (or text before cursor for `complete`).
 * 3. Builds the prompt from the action template.
 * 4. Calls the configured {@link AIProvider.complete} with streaming.
 * 5. Inserts / replaces text as chunks arrive.
 */
export default class AICommand extends Command {
	private _abortController: AbortController | null = null;

	constructor() {
		super();
		this.set('isGenerating', false);
		this.set('previewText', '');
	}

	get isGenerating(): boolean {
		return this.get('isGenerating') as boolean;
	}

	get previewText(): string {
		return (this.get('previewText') as string) ?? '';
	}

	override execute(params?: AICommandParams): void {
		if (!params) return;

		const editor = this.editor;
		if (!editor) return;

		const config = editor.config.get('aiAssistant') as AIAssistantConfig | undefined;
		if (!config?.provider) {
			throw new Error('AICommand: no AI provider configured. Set `aiAssistant.provider` in the editor config.');
		}

		const action = this._resolveAction(params.action, config);
		if (!action) {
			throw new Error(`AICommand: unknown action '${params.action}'.`);
		}

		// Gather text context.
		const { selectedText, contextText } = this._gatherText(action);

		// Build the prompt.
		const prompt = params.customPrompt ?? this._buildPrompt(action, selectedText, params.targetLanguage);

		// Abort any previous generation.
		this.abort();

		const abortController = new AbortController();
		this._abortController = abortController;

		const providerOptions: AIProviderOptions = {
			maxTokens: config.maxTokens ?? 1024,
			signal: abortController.signal,
		};

		this.set('isGenerating', true);
		this.set('previewText', '');

		// Fire-and-forget the async streaming loop.
		void this._streamGeneration(
			config,
			prompt,
			contextText,
			providerOptions,
			action,
			selectedText,
		);
	}

	/**
	 * Cancel any in-flight generation.
	 */
	abort(): void {
		if (this._abortController) {
			this._abortController.abort();
			this._abortController = null;
		}
		this.set('isGenerating', false);
	}

	override destroy(): void {
		this.abort();
		super.destroy();
	}

	// -----------------------------------------------------------------------
	// Private helpers
	// -----------------------------------------------------------------------

	private _resolveAction(actionId: string, config: AIAssistantConfig): AIAction | undefined {
		const actions = config.actions ?? AI_ACTIONS;
		return actions.find(a => a.id === actionId);
	}

	/**
	 * Gathers the relevant text from the editor:
	 * - For selection-based actions: the selected text.
	 * - For `complete`: all text before the cursor position.
	 */
	private _gatherText(action: AIAction): { selectedText: string; contextText: string } {
		const editor = this.editor!;
		const doc = editor.model;
		const selection = doc.selection;
		const root = doc.getRoot('main');

		if (action.requiresSelection) {
			const range = selection.getFirstRange();
			const selectedText = range ? this._extractTextFromRange(root, range) : '';
			const contextText = root ? this._extractAllText(root) : '';
			return { selectedText, contextText };
		}

		// For 'complete': extract all text before cursor as selectedText,
		// and full document text as context.
		const firstPos = selection.getFirstPosition();
		const allText = root ? this._extractAllText(root) : '';
		if (!firstPos || !root) {
			return { selectedText: allText, contextText: allText };
		}

		const beforeRange = new model.Range(
			model.Position.fromParentAndOffset(root, 0),
			firstPos,
		);
		const beforeText = this._extractTextFromRange(root, beforeRange);
		return { selectedText: beforeText, contextText: allText };
	}

	private _extractAllText(root: model.RootElement): string {
		const parts: string[] = [];
		this._collectText(root, parts);
		return parts.join('');
	}

	private _extractTextFromRange(
		root: model.RootElement | null,
		range: model.Range,
	): string {
		if (!root) return '';
		const parts: string[] = [];
		for (const item of range.getWalker()) {
			if (item.type === 'text') {
				parts.push(item.item.data);
			} else if (item.type === 'elementEnd') {
				// Insert newlines after block-level elements.
				parts.push('\n');
			}
		}
		return parts.join('');
	}

	private _collectText(node: model.Element, parts: string[]): void {
		for (const child of node.getChildren()) {
			if (child instanceof model.Text) {
				parts.push(child.data);
			} else if (child instanceof model.Element) {
				this._collectText(child, parts);
				parts.push('\n');
			}
		}
	}

	private _buildPrompt(action: AIAction, text: string, targetLanguage?: string): string {
		let prompt = action.promptTemplate;
		prompt = prompt.replace(/\{\{selection\}\}/g, text);
		if (targetLanguage) {
			prompt = prompt.replace(/\{\{language\}\}/g, targetLanguage);
		} else {
			prompt = prompt.replace(/\{\{language\}\}/g, 'English');
		}
		return prompt;
	}

	/**
	 * Runs the streaming loop: calls the provider, collects chunks, and
	 * inserts text into the model. For selection-based actions, the selected
	 * text is replaced; for `complete`, text is inserted at cursor.
	 */
	private async _streamGeneration(
		config: AIAssistantConfig,
		prompt: string,
		context: string,
		options: AIProviderOptions,
		action: AIAction,
		_selectedText: string,
	): Promise<void> {
		const editor = this.editor;
		if (!editor) return;

		let accumulatedText = '';

		try {
			const stream = config.provider.complete(prompt, context, options);

			for await (const chunk of stream) {
				if (!this.editor) break; // Editor was destroyed.

				accumulatedText += chunk;
				this.set('previewText', accumulatedText);
			}

			// Generation complete: commit the text into the model.
			if (accumulatedText.length > 0 && this.editor) {
				this._commitText(accumulatedText, action);
			}
		} catch (error: unknown) {
			// AbortError is expected when the user cancels.
			if (error instanceof DOMException && error.name === 'AbortError') {
				return;
			}
			// Re-fire as an observable event so UI layers can display the error.
			this.fire('error', error);
		} finally {
			this._abortController = null;
			this.set('isGenerating', false);
			this.set('previewText', '');
		}
	}

	/**
	 * Writes the generated text into the model document.
	 */
	private _commitText(text: string, action: AIAction): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			if (action.requiresSelection) {
				// Replace selected text.
				const range = editor.model.selection.getFirstRange();
				if (range && !range.isCollapsed) {
					writer.remove(range);
				}
			}

			// Insert at current cursor position.
			const position = editor.model.selection.getFirstPosition();
			if (position) {
				writer.insertText(text, position);
			}
		});
	}
}
