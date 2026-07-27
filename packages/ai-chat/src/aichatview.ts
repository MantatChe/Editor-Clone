// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { AiChatSession } from './aichatsession.js';
import type { AiChatMessage, AiChatSessionSnapshot, AiChatShortcutDefinition } from './types.js';

export interface AiChatSendEvent {
	readonly message: string;
}

export interface AiChatInsertEvent {
	readonly messageId?: string;
}

export interface AiChatShortcutEvent {
	readonly shortcutId: string;
}

export interface AiChatViewOptions {
	readonly shortcuts?: readonly AiChatShortcutDefinition[];
}

/** Renderable sidebar panel for multi-turn AI chat. */
export default class AiChatView extends View {
	private _transcript: HTMLElement | null = null;
	private _shortcuts: HTMLElement | null = null;
	private _input: HTMLTextAreaElement | null = null;
	private _status: HTMLElement | null = null;
	private _insertLatest: HTMLButtonElement | null = null;
	private readonly _shortcutButtons = new Map<string, HTMLButtonElement>();
	private readonly _shortcutDefinitions: readonly AiChatShortcutDefinition[];

	constructor(
		private readonly _session: AiChatSession,
		readonly locale?: Locale,
		options: AiChatViewOptions = {},
	) {
		super();
		this.set('isEnabled', true);
		this._shortcutDefinitions = options.shortcuts ?? [];
		this.listenTo(this._session, 'update', (_info, snapshot) =>
			this._renderSnapshot(snapshot as AiChatSessionSnapshot),
		);
		this.on('change:isEnabled', () => this._renderSnapshot(this._session.snapshot()));
	}

	override render(): void {
		super.render();
		this._renderSnapshot(this._session.snapshot());
	}

	protected override createElement(): HTMLElement {
		const aside = document.createElement('aside');
		aside.className = 'ck ck-ai-chat-sidebar';
		aside.setAttribute('aria-label', 'AI chat');
		Object.assign(aside.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.75rem',
			boxSizing: 'border-box',
			minWidth: '18rem',
			maxWidth: '28rem',
			padding: '0.75rem',
			border: '1px solid #ccced1',
			borderRadius: '6px',
			background: '#fff',
			color: '#222',
			font: '13px/1.4 system-ui, sans-serif',
		});

		const title = document.createElement('h2');
		title.className = 'ck-ai-chat__title';
		title.textContent = 'AI chat';
		Object.assign(title.style, { margin: '0', fontSize: '14px' });

		const status = document.createElement('p');
		status.className = 'ck-ai-chat__status';
		Object.assign(status.style, { margin: '0', color: '#555' });

		const shortcuts = document.createElement('section');
		shortcuts.className = 'ck-ai-chat__shortcuts';
		shortcuts.setAttribute('aria-label', 'AI chat shortcuts');
		Object.assign(shortcuts.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.4rem',
			padding: '0.5rem',
			border: '1px solid #e1e3e6',
			borderRadius: '6px',
			background: '#f8fafc',
		});
		const shortcutTitle = document.createElement('p');
		shortcutTitle.className = 'ck-ai-chat__shortcuts-title';
		shortcutTitle.textContent = 'Start with a shortcut';
		Object.assign(shortcutTitle.style, { margin: '0', color: '#555', fontSize: '12px' });
		const shortcutList = document.createElement('div');
		shortcutList.className = 'ck-ai-chat__shortcuts-list';
		Object.assign(shortcutList.style, { display: 'flex', flexWrap: 'wrap', gap: '0.35rem' });
		for (const shortcut of this._shortcutDefinitions) {
			shortcutList.append(this._createShortcutButton(shortcut));
		}
		shortcuts.append(shortcutTitle, shortcutList);

		const transcript = document.createElement('ol');
		transcript.className = 'ck-ai-chat__transcript';
		Object.assign(transcript.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.5rem',
			margin: '0',
			padding: '0',
			listStyle: 'none',
			maxHeight: '22rem',
			overflow: 'auto',
		});

		const form = document.createElement('form');
		form.className = 'ck-ai-chat__form';
		Object.assign(form.style, { display: 'flex', flexDirection: 'column', gap: '0.5rem' });
		const input = document.createElement('textarea');
		input.className = 'ck-ai-chat__input';
		input.setAttribute('aria-label', 'Message AI');
		input.rows = 3;
		Object.assign(input.style, {
			boxSizing: 'border-box',
			width: '100%',
			resize: 'vertical',
			padding: '0.45rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
		});
		const controls = document.createElement('div');
		Object.assign(controls.style, { display: 'flex', justifyContent: 'space-between', gap: '0.5rem' });
		const insertLatest = document.createElement('button');
		insertLatest.type = 'button';
		insertLatest.className = 'ck-ai-chat__insert-latest';
		insertLatest.textContent = 'Insert latest';
		insertLatest.disabled = true;
		Object.assign(insertLatest.style, buttonStyles());
		insertLatest.addEventListener('click', event => {
			event.preventDefault();
			this.fire('insert', {} satisfies AiChatInsertEvent);
		});
		const send = document.createElement('button');
		send.type = 'submit';
		send.className = 'ck-ai-chat__send';
		send.textContent = 'Send';
		Object.assign(send.style, buttonStyles());
		controls.append(insertLatest, send);
		form.append(input, controls);
		form.addEventListener('submit', event => {
			event.preventDefault();
			const message = input.value.trim();
			if (!message) return;
			this.fire('send', { message } satisfies AiChatSendEvent);
			input.value = '';
		});

		aside.append(title, status, shortcuts, transcript, form);
		this._transcript = transcript;
		this._shortcuts = shortcuts;
		this._input = input;
		this._status = status;
		this._insertLatest = insertLatest;
		return aside;
	}

	private _renderSnapshot(snapshot: AiChatSessionSnapshot): void {
		if (!this._transcript || !this._status) return;
		this._status.textContent =
			snapshot.state === 'streaming' ? 'AI is responding…' : 'Ask about the current document.';
		this._transcript.replaceChildren();
		if (snapshot.messages.length === 0) {
			const empty = document.createElement('li');
			empty.className = 'ck-ai-chat__empty';
			empty.textContent = 'No messages yet.';
			Object.assign(empty.style, { color: '#666' });
			this._transcript.append(empty);
		} else {
			for (const message of snapshot.messages) this._transcript.append(this._createMessageElement(message));
		}
		this._syncShortcuts(snapshot);
		if (this._insertLatest) this._insertLatest.disabled = !snapshot.messages.some(hasAssistantContent);
	}

	private _createShortcutButton(shortcut: AiChatShortcutDefinition): HTMLButtonElement {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'ck-ai-chat__shortcut';
		button.textContent = shortcut.label;
		button.title = shortcut.title ?? shortcut.label;
		button.dataset.shortcutId = shortcut.id;
		if (shortcut.ariaLabel) button.setAttribute('aria-label', shortcut.ariaLabel);
		Object.assign(button.style, {
			...buttonStyles(),
			alignSelf: 'auto',
			background: '#fff',
		});
		button.addEventListener('mousedown', event => event.preventDefault());
		button.addEventListener('click', event => {
			event.preventDefault();
			this.fire('shortcut', { shortcutId: shortcut.id } satisfies AiChatShortcutEvent);
		});
		this._shortcutButtons.set(shortcut.id, button);
		return button;
	}

	private _createMessageElement(message: AiChatMessage): HTMLElement {
		const item = document.createElement('li');
		item.className = `ck-ai-chat-message ck-ai-chat-message--${message.role}`;
		item.dataset.messageId = message.id;
		Object.assign(item.style, {
			display: 'flex',
			flexDirection: 'column',
			gap: '0.35rem',
			padding: '0.6rem',
			border: '1px solid #e1e3e6',
			borderRadius: '6px',
			background: message.role === 'assistant' ? '#f8fafc' : '#fffbe8',
		});
		const header = document.createElement('div');
		header.className = 'ck-ai-chat-message__header';
		Object.assign(header.style, { display: 'flex', justifyContent: 'space-between', gap: '0.5rem' });
		const role = document.createElement('strong');
		role.textContent = message.role === 'assistant' ? 'Assistant' : message.role === 'user' ? 'You' : 'System';
		const state = document.createElement('span');
		state.className = 'ck-ai-chat-message__state';
		state.textContent = message.state;
		header.append(role, state);
		const body = document.createElement('p');
		body.className = 'ck-ai-chat-message__content';
		body.textContent = message.content || (message.state === 'streaming' ? '…' : '');
		Object.assign(body.style, { margin: '0', whiteSpace: 'pre-wrap' });
		item.append(header, body);
		if (message.role === 'assistant' && message.content) {
			const insert = document.createElement('button');
			insert.type = 'button';
			insert.className = 'ck-ai-chat-message__insert';
			insert.textContent = 'Insert';
			Object.assign(insert.style, buttonStyles());
			insert.addEventListener('click', event => {
				event.preventDefault();
				this.fire('insert', { messageId: message.id } satisfies AiChatInsertEvent);
			});
			item.append(insert);
		}
		return item;
	}

	private _syncShortcuts(snapshot: AiChatSessionSnapshot): void {
		if (!this._shortcuts) return;
		const shouldShow = this._shortcutDefinitions.length > 0 && snapshot.messages.length === 0;
		this._shortcuts.hidden = !shouldShow;
		this._shortcuts.style.display = shouldShow ? 'flex' : 'none';
		const enabled = this.get('isEnabled') !== false && snapshot.state !== 'streaming';
		for (const button of this._shortcutButtons.values()) button.disabled = !enabled;
	}
}

function hasAssistantContent(message: AiChatMessage): boolean {
	return message.role === 'assistant' && Boolean(message.content);
}

function buttonStyles(): Partial<CSSStyleDeclaration> {
	return {
		alignSelf: 'end',
		padding: '0.35rem 0.55rem',
		border: '1px solid #ccced1',
		borderRadius: '4px',
		background: '#fff',
		cursor: 'pointer',
	};
}
