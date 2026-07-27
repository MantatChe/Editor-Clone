// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { priorities } from '@editor-clone/utils';
import {
	COMMAND_PALETTE_UI_PLUGIN,
	DEFAULT_COMMAND_PALETTE_MAX_RESULTS,
	OPEN_COMMAND_PALETTE_KEYSTROKE,
} from './constants.js';
import CommandPaletteRegistry, { readCommandPaletteConfig } from './commandpaletteregistry.js';
import CommandPaletteView from './commandpaletteview.js';
import type { CommandPaletteConfig, CommandPaletteResolvedAction } from './types.js';

type EditorWithEditableUI = Editor & {
	readonly ui?: {
		readonly view?: {
			readonly element?: HTMLElement | null;
			readonly editable?: { readonly element?: HTMLElement | null } | null;
			readonly editableView?: { readonly element?: HTMLElement | null } | null;
		};
	};
};

/** Opens and synchronizes the searchable command palette UI. */
export default class CommandPaletteUI extends Plugin {
	static override readonly pluginName = COMMAND_PALETTE_UI_PLUGIN;
	static override readonly requires = [CommandPaletteRegistry];

	private _view: CommandPaletteView | null = null;
	private _container: HTMLElement | null = null;
	private _mounted = false;
	private _lastActions: CommandPaletteResolvedAction[] = [];
	private readonly _onDocumentKeyDown = (event: KeyboardEvent): void => this._handleDocumentKeyDown(event);

	override init(): void {
		this.editor.config.define({
			commandPalette: {
				enabled: true,
				container: null,
				maxResults: DEFAULT_COMMAND_PALETTE_MAX_RESULTS,
				featureFlags: {},
				actions: [],
			} satisfies CommandPaletteConfig,
		});

		this.editor.keystrokes.set(
			OPEN_COMMAND_PALETTE_KEYSTROKE,
			(_event, cancel) => {
				if (this.editor.editing.view.isComposing) return false;
				if (!this.open()) return false;
				cancel();
				return true;
			},
			{ priority: priorities.high },
		);

		this.listenTo(this.editor.editing.view, 'keydown', (evt, ...args) => {
			const event = args[0] as KeyboardEvent;
			if (event.isComposing || this.editor.editing.view.isComposing || event.key !== 'Escape') return;
			if (!this._view?.isOpen) return;
			event.preventDefault();
			evt.stop();
			this._closeAndFocusEditable();
		});
	}

	override afterInit(): void {
		if (readCommandPaletteConfig(this.editor.config.get('commandPalette')) === false) return;
		this._mount();
		this.listenTo(this.editor, 'ready', () => this._mount());
		this.listenTo(this.editor.model.selection, 'change:range', () => this._refreshOpenActions());
		this.listenTo(this.editor.model, 'change:data', () => this._refreshOpenActions());
		this.listenTo(this.editor.editing.view, 'change:isComposing', (_info, isComposing) => {
			if (isComposing) this.close();
		});
		if (typeof document !== 'undefined') document.addEventListener('keydown', this._onDocumentKeyDown, true);
	}

	override destroy(): void {
		if (typeof document !== 'undefined') document.removeEventListener('keydown', this._onDocumentKeyDown, true);
		this._view?.destroy();
		this._view = null;
		this._container = null;
		this._mounted = false;
		this._lastActions = [];
		super.destroy();
	}

	open(): boolean {
		const config = readCommandPaletteConfig(this.editor.config.get('commandPalette'));
		if (config === false || config.enabled === false || this.editor.editing.view.isComposing) return false;
		this._mount();
		const container = this._container ?? this._resolveContainer();
		if (!container) return false;
		this._container = container;
		ensurePositionedContainer(container);
		const view = this._ensureView();
		if (!view.isRendered) view.render();
		if (view.element && !view.element.parentNode) container.appendChild(view.element);
		this._lastActions = this._registry().resolveActions();
		view.open(this._lastActions, { maxResults: config.maxResults });
		return true;
	}

	close(): void {
		this._view?.close();
	}

	focus(): boolean {
		if (!this._view?.isOpen && !this.open()) return false;
		this._view?.focus();
		return true;
	}

	get view(): CommandPaletteView | null {
		return this._view;
	}

	private _handleDocumentKeyDown(event: KeyboardEvent): void {
		if (event.isComposing || this.editor.editing.view.isComposing) return;
		if (isOpenPaletteKeystroke(event)) {
			if (this.open()) {
				event.preventDefault();
				event.stopPropagation();
			}
			return;
		}
		if (event.key === 'Escape' && this._view?.isOpen) {
			event.preventDefault();
			event.stopPropagation();
			this._closeAndFocusEditable();
		}
	}

	private _mount(): void {
		if (this._mounted) return;
		const container = this._resolveContainer();
		if (!container) return;
		this._container = container;
		this._mounted = true;
		ensurePositionedContainer(container);
		const view = this._ensureView();
		if (!view.isRendered) view.render();
		if (view.element && !view.element.parentNode) container.appendChild(view.element);
	}

	private _ensureView(): CommandPaletteView {
		if (this._view && !this._view.isDestroyed) return this._view;
		const view = new CommandPaletteView(this.editor.locale);
		view.on('execute', (_info, id) => this._executeAction(String(id)));
		view.on('escape', () => this._closeAndFocusEditable());
		this._view = view;
		return view;
	}

	private _executeAction(id: string): void {
		const action = this._lastActions.find(candidate => candidate.id === id);
		if (!action || !action.isEnabled || this.editor.editing.view.isComposing) return;
		action.execute();
		this.close();
		this._focusEditable();
	}

	private _refreshOpenActions(): void {
		if (!this._view?.isOpen) return;
		this._lastActions = this._registry().resolveActions();
		this._view.setActions(this._lastActions);
	}

	private _closeAndFocusEditable(): void {
		this.close();
		this._focusEditable();
	}

	private _focusEditable(): void {
		if (!this.editor.editing.view.isComposing) resolveEditableElement(this.editor)?.focus();
	}

	private _resolveContainer(): HTMLElement | null {
		const config = readCommandPaletteConfig(this.editor.config.get('commandPalette'));
		if (config !== false && config.container) return config.container;
		const editable = resolveEditableElement(this.editor);
		return editable?.parentElement ?? resolveEditorUIElement(this.editor) ?? null;
	}

	private _registry(): CommandPaletteRegistry {
		return this.editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;
	}
}

function resolveEditableElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.editableView?.element ?? candidate.ui?.view?.editable?.element ?? null;
}

function resolveEditorUIElement(editor: Editor): HTMLElement | null {
	const candidate = editor as EditorWithEditableUI;
	return candidate.ui?.view?.element ?? null;
}

function ensurePositionedContainer(container: HTMLElement): void {
	if (container.style.position) return;
	const computed = globalThis.getComputedStyle?.(container).position;
	if (!computed || computed === 'static') container.style.position = 'relative';
}

function isOpenPaletteKeystroke(event: KeyboardEvent): boolean {
	return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k';
}
