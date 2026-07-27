// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import type {
	AiChatMessage,
	AiChatMessageRole,
	AiChatMessageState,
	AiChatSessionSnapshot,
	AiChatSessionState,
} from './types.js';

export class AiChatSession extends Observable {
	readonly id: string;
	private readonly _messages: AiChatMessage[] = [];
	private _state: AiChatSessionState = 'idle';
	private _activeAssistantMessageId: string | undefined;
	private _messageSeq = 0;
	private _error: unknown;

	constructor(options: { readonly id: string; readonly initialMessages?: readonly AiChatMessage[] }) {
		super();
		this.id = options.id;
		for (const message of options.initialMessages ?? []) this._messages.push({ ...message });
		this.set('state', this._state);
		this.set('messages', this.messages);
	}

	get messages(): readonly AiChatMessage[] {
		return this._messages.map(message => ({ ...message }));
	}

	get state(): AiChatSessionState {
		return this._state;
	}

	get activeAssistantMessageId(): string | undefined {
		return this._activeAssistantMessageId;
	}

	addMessage(role: AiChatMessageRole, content: string, state: AiChatMessageState = 'complete'): AiChatMessage {
		const message: AiChatMessage = {
			id: `ai-chat-message-${++this._messageSeq}`,
			role,
			content,
			createdAt: Date.now(),
			state,
		};
		this._messages.push(message);
		this._emitChange();
		return { ...message };
	}

	beginAssistantMessage(): AiChatMessage {
		const message = this.addMessage('assistant', '', 'streaming');
		this._activeAssistantMessageId = message.id;
		this._state = 'streaming';
		this._error = undefined;
		this._emitChange();
		return message;
	}

	appendToMessage(messageId: string, text: string): AiChatMessage | null {
		if (!text) return this.getMessage(messageId);
		const index = this._messages.findIndex(message => message.id === messageId);
		if (index === -1) return null;
		const current = this._messages[index]!;
		this._messages[index] = { ...current, content: current.content + text };
		this._emitChange();
		return { ...this._messages[index]! };
	}

	completeMessage(messageId: string): AiChatMessage | null {
		const updated = this._setMessageState(messageId, 'complete');
		this._state = 'idle';
		this._activeAssistantMessageId = undefined;
		this._emitChange();
		return updated;
	}

	failMessage(messageId: string, error: unknown): AiChatMessage | null {
		const index = this._messages.findIndex(message => message.id === messageId);
		if (index === -1) return null;
		this._messages[index] = { ...this._messages[index]!, state: 'failed', error };
		this._state = 'failed';
		this._activeAssistantMessageId = undefined;
		this._error = error;
		this._emitChange();
		return { ...this._messages[index]! };
	}

	getMessage(messageId: string): AiChatMessage | null {
		const message = this._messages.find(item => item.id === messageId);
		return message ? { ...message } : null;
	}

	getLatestAssistantMessage(): AiChatMessage | null {
		for (let i = this._messages.length - 1; i >= 0; i--) {
			const message = this._messages[i]!;
			if (message.role === 'assistant' && message.content) return { ...message };
		}
		return null;
	}

	snapshot(): AiChatSessionSnapshot {
		return {
			id: this.id,
			state: this._state,
			messages: this.messages,
			activeAssistantMessageId: this._activeAssistantMessageId,
			error: this._error,
		};
	}

	private _setMessageState(messageId: string, state: AiChatMessage['state']): AiChatMessage | null {
		const index = this._messages.findIndex(message => message.id === messageId);
		if (index === -1) return null;
		this._messages[index] = { ...this._messages[index]!, state };
		return { ...this._messages[index]! };
	}

	private _emitChange(): void {
		this.set('state', this._state);
		this.set('messages', this.messages);
		const snapshot = this.snapshot();
		this.fire('update', snapshot);
	}
}
