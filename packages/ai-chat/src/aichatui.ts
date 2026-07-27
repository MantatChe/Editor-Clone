// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import {
	AI_CHAT_COMPONENT,
	AI_CHAT_INSERT_COMMAND,
	AI_CHAT_SEND_COMMAND,
	AI_CHAT_SHORTCUT_COMMAND,
} from './constants.js';
import AiChatEditing from './aichatediting.js';
import AiChatView from './aichatview.js';
import type { AiChatConfig } from './types.js';

/** Registers and optionally mounts the AI chat sidebar UI. */
export default class AiChatUI extends Plugin {
	static override readonly pluginName = 'AiChatUI';
	static override readonly requires = [AiChatEditing];

	private _view: AiChatView | null = null;

	override init(): void {
		const ui = getEditorUI(this.editor);
		if (ui && !ui.componentFactory.has(AI_CHAT_COMPONENT)) {
			ui.componentFactory.add(AI_CHAT_COMPONENT, locale => this._createView(locale));
		}
	}

	override afterInit(): void {
		const container = readAiChatContainer(this.editor.config.get('aiChat'));
		if (container) container.appendChild(this.element);
	}

	get element(): HTMLElement {
		const view = this._ensureView();
		if (!view.isRendered) view.render();
		return view.element!;
	}

	override destroy(): void {
		this._view?.destroy();
		this._view = null;
		super.destroy();
	}

	private _ensureView(): AiChatView {
		if (!this._view || this._view.isDestroyed) this._view = this._createView(this.editor.locale);
		return this._view;
	}

	private _createView(locale: ConstructorParameters<typeof AiChatView>[1]): AiChatView {
		const editing = this.editor.plugins.get('AiChatEditing') as AiChatEditing | undefined;
		if (!editing) throw new Error('AiChatUI requires AiChatEditing');
		const view = new AiChatView(editing.session, locale, { shortcuts: editing.shortcuts });
		const sendCommand = this.editor.commands.get(AI_CHAT_SEND_COMMAND);
		if (sendCommand) view.bind('isEnabled').to(sendCommand, 'isEnabled');
		view.on('send', (_info, event) => {
			const payload = event as { message: string };
			void this.editor.execute(AI_CHAT_SEND_COMMAND, payload);
		});
		view.on('insert', (_info, event) => {
			const payload = (event ?? {}) as { messageId?: string };
			this.editor.execute(AI_CHAT_INSERT_COMMAND, payload);
		});
		view.on('shortcut', (_info, event) => {
			const payload = event as { shortcutId: string };
			void this.editor.execute(AI_CHAT_SHORTCUT_COMMAND, payload);
		});
		return view;
	}
}

function readAiChatContainer(raw: unknown): HTMLElement | null {
	const value = raw && typeof raw === 'object' ? (raw as AiChatConfig) : {};
	return isHTMLElementLike(value.container) ? value.container : null;
}

function isHTMLElementLike(value: unknown): value is HTMLElement {
	return (
		typeof value === 'object' &&
		value !== null &&
		'appendChild' in value &&
		'tagName' in value &&
		'nodeType' in value
	);
}
