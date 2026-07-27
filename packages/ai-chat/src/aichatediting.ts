// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ParagraphEditing } from '@editor-clone/paragraph';
import type { AiGenerateOptions, AiProvider } from '@editor-clone/ai-core';
import {
	AI_CHAT_INSERT_COMMAND,
	AI_CHAT_SEND_COMMAND,
	AI_CHAT_SHORTCUT_COMMAND,
	DEFAULT_AI_CHAT_SYSTEM_PROMPT,
} from './constants.js';
import { AiChatSession } from './aichatsession.js';
import AiChatSendCommand from './aichatsendcommand.js';
import AiChatInsertCommand from './aichatinsertcommand.js';
import { buildEditorContext } from './context.js';
import { buildAiChatPrompt, cloneMessagesForPrompt } from './prompt.js';
import { insertAssistantTextAtSelection } from './safeinsert.js';
import AiChatShortcutCommand from './shortcuts/aichatshortcutcommand.js';
import { resolveAiChatShortcuts } from './shortcuts/defaults.js';
import { renderAiChatShortcutPrompt } from './shortcuts/template.js';
import type {
	AiChatConfig,
	AiChatInsertOptions,
	AiChatSendOptions,
	AiChatSessionSnapshot,
	AiChatShortcutDefinition,
	AiChatShortcutSendOptions,
} from './types.js';

/** Editing pipeline for provider-neutral, editor-aware AI chat. */
export default class AiChatEditing extends Plugin {
	static override readonly pluginName = 'AiChatEditing';
	static override readonly requires = [ParagraphEditing];

	readonly session = new AiChatSession({ id: 'ai-chat-session' });

	override init(): void {
		this.editor.config.define({
			aiChat: {
				provider: undefined,
				systemPrompt: DEFAULT_AI_CHAT_SYSTEM_PROMPT,
				contextWindow: { maxCharacters: 6000, includeSelection: true },
				container: undefined,
				shortcuts: undefined,
				streamOptions: undefined,
				initialMessages: [],
				onChange: undefined,
			} satisfies AiChatConfig,
		});
		this._seedInitialMessages();
		this.editor.addCommand(AI_CHAT_SEND_COMMAND, new AiChatSendCommand());
		this.editor.addCommand(AI_CHAT_INSERT_COMMAND, new AiChatInsertCommand());
		this.editor.addCommand(AI_CHAT_SHORTCUT_COMMAND, new AiChatShortcutCommand());
		this.listenTo(this.session, 'update', (_info, snapshot) => {
			this._notifyChange(snapshot as AiChatSessionSnapshot);
			this.editor.commands.get(AI_CHAT_SEND_COMMAND)?.refresh();
			this.editor.commands.get(AI_CHAT_INSERT_COMMAND)?.refresh();
			this.editor.commands.get(AI_CHAT_SHORTCUT_COMMAND)?.refresh();
		});
	}

	get shortcuts(): readonly AiChatShortcutDefinition[] {
		return resolveAiChatShortcuts(this._readConfig().shortcuts);
	}

	async sendMessage(options: AiChatSendOptions = {}): Promise<AiChatSessionSnapshot> {
		const message = options.message?.trim();
		if (!message) throw new Error('AI chat requires a non-empty message');
		const config = this._readConfig();
		const provider = options.provider ?? config.provider;
		if (!provider) throw new Error('AI chat requires an AiProvider');
		if (this.session.state === 'streaming') throw new Error('AI chat is already streaming a response');

		this.session.addMessage('user', message);
		const assistant = this.session.beginAssistantMessage();
		const promptMessages = cloneMessagesForPrompt(this.session.messages).filter(item => item.id !== assistant.id);
		const prompt = buildAiChatPrompt({
			editor: this.editor,
			systemPrompt: options.systemPrompt ?? config.systemPrompt,
			editorContext: buildEditorContext(this.editor, options.contextWindow ?? config.contextWindow),
			messages: promptMessages,
		});
		const streamOptions = {
			...(config.streamOptions ?? {}),
			...(options.options ?? {}),
		} satisfies AiGenerateOptions;

		this.fire('request:start', this.session.snapshot());
		try {
			await this._streamAssistant(provider, prompt, streamOptions, assistant.id);
			this.session.completeMessage(assistant.id);
			this.fire('request:done', this.session.snapshot());
			return this.session.snapshot();
		} catch (error) {
			this.session.failMessage(assistant.id, error);
			this.fire('request:failed', this.session.snapshot(), error);
			throw error;
		}
	}

	async sendShortcut(options: AiChatShortcutSendOptions = {}): Promise<AiChatSessionSnapshot> {
		const config = this._readConfig();
		const shortcut = this._resolveShortcut(options, config);
		const contextWindow = options.contextWindow ?? config.contextWindow;
		const message = renderAiChatShortcutPrompt({
			editor: this.editor,
			shortcut,
			editorContext: buildEditorContext(this.editor, contextWindow),
		});
		const streamOptions = {
			...(shortcut.options ?? {}),
			...(options.options ?? {}),
		} satisfies AiGenerateOptions;
		this.fire('shortcut', { shortcut, message });
		return this.sendMessage({
			message,
			provider: options.provider,
			systemPrompt: options.systemPrompt ?? shortcut.systemPrompt,
			options: streamOptions,
			contextWindow,
		});
	}

	insertResponse(options: AiChatInsertOptions = {}): string | null {
		const text = options.text ?? this._resolveMessageText(options.messageId);
		if (!text) return null;
		insertAssistantTextAtSelection(this.editor, text);
		this.fire('insert', { text, messageId: options.messageId });
		return text;
	}

	private async _streamAssistant(
		provider: AiProvider,
		prompt: Parameters<AiProvider['generate']>[0],
		options: AiGenerateOptions,
		messageId: string,
	): Promise<void> {
		for await (const chunk of provider.generate(prompt, options)) {
			if (chunk.done || !chunk.text) continue;
			this.session.appendToMessage(messageId, chunk.text);
			this.fire('request:chunk', chunk, this.session.snapshot());
		}
	}

	private _resolveMessageText(messageId: string | undefined): string | null {
		const message = messageId ? this.session.getMessage(messageId) : this.session.getLatestAssistantMessage();
		return message?.role === 'assistant' ? message.content : null;
	}

	private _resolveShortcut(options: AiChatShortcutSendOptions, config: AiChatConfig): AiChatShortcutDefinition {
		if (options.shortcut) return options.shortcut;
		const shortcuts = resolveAiChatShortcuts(config.shortcuts);
		const shortcutId = options.shortcutId ?? shortcuts[0]?.id;
		const shortcut = shortcuts.find(item => item.id === shortcutId);
		if (!shortcut) throw new Error(`Unknown AI chat shortcut: ${String(shortcutId)}`);
		return shortcut;
	}

	private _readConfig(): AiChatConfig {
		return (this.editor.config.get('aiChat') as AiChatConfig | undefined) ?? {};
	}

	private _seedInitialMessages(): void {
		const config = this._readConfig();
		for (const message of config.initialMessages ?? []) {
			if (message.role === 'system' || message.role === 'user' || message.role === 'assistant') {
				this.session.addMessage(message.role, message.content, message.state);
			}
		}
	}

	private _notifyChange(snapshot: AiChatSessionSnapshot): void {
		const config = this._readConfig();
		config.onChange?.(snapshot);
	}
}
