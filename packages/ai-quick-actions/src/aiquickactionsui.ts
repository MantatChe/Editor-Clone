// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import AiQuickActionsEditing from './aiquickactionsediting.js';
import AiQuickActionsView from './aiquickactionsview.js';
import { AI_QUICK_ACTION_COMMAND, AI_QUICK_ACTIONS_COMPONENT } from './constants.js';
import { rangePath } from './textutils.js';
import type { AiQuickActionSession } from './session.js';
import type { AiQuickActionsConfig } from './types.js';

/** Registers toolbar component and floating selection balloon for AI quick actions. */
export default class AiQuickActionsUI extends Plugin {
	static override readonly pluginName = 'AiQuickActionsUI';
	static override readonly requires = [AiQuickActionsEditing];

	private _balloon: AiQuickActionsView | null = null;

	override init(): void {
		const ui = getEditorUI(this.editor);
		const command = this.editor.commands.get(AI_QUICK_ACTION_COMMAND);
		const editing = this.editor.plugins.get('AiQuickActionsEditing') as AiQuickActionsEditing;
		if (!ui || !command) return;

		if (!ui.componentFactory.has(AI_QUICK_ACTIONS_COMPONENT)) {
			ui.componentFactory.add(AI_QUICK_ACTIONS_COMPONENT, locale => {
				const view = this._createView(locale);
				view.bind('isEnabled').to(command, 'isEnabled');
				return view;
			});
		}

		this.listenTo(editing, 'session:start', (_info, session) =>
			this._balloon?.setSession(session as AiQuickActionSession),
		);
		this.listenTo(editing, 'session:done', (_info, session) =>
			this._balloon?.setSession(session as AiQuickActionSession),
		);
		this.listenTo(editing, 'session:accepted', () => this._balloon?.setSession(null));
		this.listenTo(editing, 'session:rejected', () => this._balloon?.setSession(null));
	}

	override afterInit(): void {
		const container = this._resolveContainer();
		if (!container) return;
		const balloon = this._ensureBalloon();
		if (!balloon.isRendered) balloon.render();
		if (balloon.element && !balloon.element.parentNode) container.appendChild(balloon.element);
		this._syncBalloonWithSelection();
		this.listenTo(this.editor.model.selection, 'change:range', () => this._syncBalloonWithSelection());
	}

	override destroy(): void {
		this._balloon?.destroy();
		this._balloon = null;
		super.destroy();
	}

	private _ensureBalloon(): AiQuickActionsView {
		if (!this._balloon || this._balloon.isDestroyed) this._balloon = this._createView(this.editor.locale);
		return this._balloon;
	}

	private _createView(locale: ConstructorParameters<typeof AiQuickActionsView>[0]): AiQuickActionsView {
		const editing = this.editor.plugins.get('AiQuickActionsEditing') as AiQuickActionsEditing;
		const view = new AiQuickActionsView(locale, editing.actions);
		view.on('execute', (_info, payload) => {
			if (this.editor.editing.view.isComposing) return;
			void this.editor.execute(AI_QUICK_ACTION_COMMAND, payload);
		});
		view.on('accept', () => editing.acceptActiveSession());
		view.on('reject', () => editing.rejectActiveSession());
		return view;
	}

	private _syncBalloonWithSelection(): void {
		const balloon = this._balloon;
		if (!balloon) return;
		const editing = this.editor.plugins.get('AiQuickActionsEditing') as AiQuickActionsEditing | undefined;
		const range = this.editor.model.selection.getFirstRange();
		if (!range || range.isCollapsed) {
			if (editing?.activeSession) return;
			balloon.close();
			return;
		}
		const path = rangePath(range);
		balloon.open({ startPath: path.start, endPath: path.end, rect: readNativeSelectionRect() });
	}

	private _resolveContainer(): HTMLElement | null {
		const config = (this.editor.config.get('aiQuickActions') as AiQuickActionsConfig | undefined) ?? {};
		if (config.container) return config.container;
		const ui = this.editor as {
			readonly ui?: { readonly view?: { readonly editable?: { readonly element?: HTMLElement | null } } };
		};
		return ui.ui?.view?.editable?.element?.parentElement ?? null;
	}
}

function readNativeSelectionRect(): DOMRect | null {
	const selection = globalThis.document?.getSelection?.();
	if (!selection || selection.rangeCount === 0) return null;
	try {
		return selection.getRangeAt(0).getBoundingClientRect();
	} catch {
		return null;
	}
}
