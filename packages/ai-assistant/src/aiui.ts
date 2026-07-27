// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import type { AIAction } from './aiactions.js';
import type { AIAssistantConfig } from './aiconfig.js';
import AICommand from './aicommand.js';
import { AI_ACTIONS } from './aiactions.js';

/**
 * State of the AI action picker overlay managed by {@link AIUI}.
 */
export interface AIUIPanelState {
	/** Whether the action picker panel is currently visible. */
	isOpen: boolean;
	/** Filtered list of actions shown in the panel. */
	filteredActions: readonly AIAction[];
	/** Currently highlighted action index. */
	highlightIndex: number;
	/** Current filter / search query. */
	query: string;
}

/**
 * Handles the UI surface for AI assistant interactions:
 *
 * - **Keyboard shortcut** (default `Ctrl+/`) opens an action picker panel.
 * - **Slash commands**: typing `/` followed by an action name filters the list.
 * - **Ghost text preview**: while generating, a grayed-out preview of
 *   the accumulated tokens is shown inline.
 * - **Accept / dismiss**: `Tab` or `Enter` accepts; `Escape` dismisses.
 *
 * This plugin is headless — it exposes observable state and fires events that
 * a concrete view layer (DOM, React, etc.) can consume to render UI.
 */
export default class AIUI extends Plugin {
	static override readonly pluginName = 'AIUI';
	static override readonly requires = [] as const;

	private _panelState: AIUIPanelState = {
		isOpen: false,
		filteredActions: [],
		highlightIndex: 0,
		query: '',
	};

	/** Whether an inline ghost-text preview is being displayed. */
	private _ghostTextVisible = false;

	override init(): void {
		const editor = this.editor;
		const config = editor.config.get('aiAssistant') as AIAssistantConfig | undefined;
		const shortcut = config?.shortcut ?? 'Ctrl+/';

		// Register keyboard shortcut to toggle the action picker.
		editor.keystrokes.set(shortcut, (event: KeyboardEvent, cancel: () => void) => {
			if (this._panelState.isOpen) {
				this._closePanel();
			} else {
				this._openPanel();
			}
			cancel();
			return true;
		});

		this._registerPanelKeystrokes(editor);
		this._registerSlashCommandInterceptor(editor);
		this._registerGhostTextSync(editor);
	}

	// -----------------------------------------------------------------------
	// Public API
	// -----------------------------------------------------------------------

	get panelState(): Readonly<AIUIPanelState> {
		return this._panelState;
	}

	get isGhostTextVisible(): boolean {
		return this._ghostTextVisible;
	}

	openPanel(): void {
		this._openPanel();
	}

	closePanel(): void {
		this._closePanel();
	}

	/**
	 * Accept the current ghost-text preview (no-op if not generating).
	 * The AICommand handles insertion, so this just clears ghost state.
	 */
	acceptPreview(): void {
		this._ghostTextVisible = false;
		this.fire('ghostText:hide');
	}

	/**
	 * Dismiss / cancel the current preview and abort generation.
	 */
	dismissPreview(): void {
		const command = this.editor.commands.get('ai') as AICommand | undefined;
		if (command) {
			command.abort();
		}
		this._ghostTextVisible = false;
		this.fire('ghostText:hide');
	}

	// -----------------------------------------------------------------------
	// Panel management
	// -----------------------------------------------------------------------

	private _openPanel(): void {
		const config = this.editor.config.get('aiAssistant') as AIAssistantConfig | undefined;
		const actions = config?.actions ?? AI_ACTIONS;

		this._panelState = {
			isOpen: true,
			filteredActions: actions,
			highlightIndex: 0,
			query: '',
		};
		this.fire('panel:open', this._panelState);
	}

	private _closePanel(): void {
		this._panelState = {
			...this._panelState,
			isOpen: false,
			query: '',
			highlightIndex: 0,
		};
		this.fire('panel:close');
	}

	/**
	 * Update the filter query and recompute visible actions.
	 */
	filterActions(query: string): void {
		const config = this.editor.config.get('aiAssistant') as AIAssistantConfig | undefined;
		const actions = config?.actions ?? AI_ACTIONS;
		const lowerQuery = query.toLowerCase();

		const filtered = lowerQuery.length === 0
			? actions
			: actions.filter(a =>
				a.label.toLowerCase().includes(lowerQuery) ||
				a.id.toLowerCase().includes(lowerQuery),
			);

		this._panelState = {
			...this._panelState,
			query,
			filteredActions: filtered,
			highlightIndex: 0,
		};
		this.fire('panel:update', this._panelState);
	}

	/**
	 * Execute the currently highlighted action from the panel.
	 */
	private _executeHighlighted(): void {
		const { filteredActions, highlightIndex } = this._panelState;
		const action = filteredActions[highlightIndex];
		if (!action) return;

		this._closePanel();
		this.editor.execute('ai', { action: action.id });
	}

	// -----------------------------------------------------------------------
	// Keystroke registration
	// -----------------------------------------------------------------------

	/**
	 * Register panel navigation keys: ArrowUp, ArrowDown, Enter, Escape.
	 */
	private _registerPanelKeystrokes(editor: Editor): void {
		editor.keystrokes.set('ArrowDown', (event: KeyboardEvent, cancel: () => void) => {
			if (!this._panelState.isOpen) return false;
			const max = this._panelState.filteredActions.length - 1;
			this._panelState = {
				...this._panelState,
				highlightIndex: Math.min(this._panelState.highlightIndex + 1, max),
			};
			this.fire('panel:update', this._panelState);
			cancel();
			return true;
		});

		editor.keystrokes.set('ArrowUp', (event: KeyboardEvent, cancel: () => void) => {
			if (!this._panelState.isOpen) return false;
			this._panelState = {
				...this._panelState,
				highlightIndex: Math.max(this._panelState.highlightIndex - 1, 0),
			};
			this.fire('panel:update', this._panelState);
			cancel();
			return true;
		});

		editor.keystrokes.set('Enter', (event: KeyboardEvent, cancel: () => void) => {
			if (!this._panelState.isOpen) return false;
			this._executeHighlighted();
			cancel();
			return true;
		});

		editor.keystrokes.set('Escape', (event: KeyboardEvent, cancel: () => void) => {
			if (this._ghostTextVisible) {
				this.dismissPreview();
				cancel();
				return true;
			}
			if (this._panelState.isOpen) {
				this._closePanel();
				cancel();
				return true;
			}
			return false;
		});

		editor.keystrokes.set('Tab', (event: KeyboardEvent, cancel: () => void) => {
			if (this._ghostTextVisible) {
				this.acceptPreview();
				cancel();
				return true;
			}
			return false;
		});
	}

	/**
	 * Intercept text input to detect `/` at the start of an empty block,
	 * which opens the action picker in slash-command mode.
	 */
	private _registerSlashCommandInterceptor(_editor: Editor): void {
		// Slash-command detection is wired through the editing view's
		// `input` event once the view layer is available. In headless mode
		// we expose `openPanel()` / `filterActions()` for programmatic use.
		//
		// A concrete view integration would listen for `beforeinput` on the
		// editable element, detect '/' typed at the beginning of a block,
		// and call `this.openPanel()`.
	}

	/**
	 * Sync ghost-text visibility with the AICommand's `isGenerating` and
	 * `previewText` observable properties.
	 */
	private _registerGhostTextSync(_editor: Editor): void {
		// Wired in afterInit once the command exists.
	}

	override afterInit(): void {
		const command = this.editor.commands.get('ai') as AICommand | undefined;
		if (!command) return;

		this.listenTo(command, 'change:isGenerating', () => {
			const generating = command.isGenerating;
			if (generating) {
				this._ghostTextVisible = true;
				this.fire('ghostText:show');
			} else {
				this._ghostTextVisible = false;
				this.fire('ghostText:hide');
			}
		});

		this.listenTo(command, 'change:previewText', () => {
			if (this._ghostTextVisible) {
				this.fire('ghostText:update', command.previewText);
			}
		});
	}

	override destroy(): void | Promise<void> {
		this._closePanel();
		this._ghostTextVisible = false;
		return super.destroy();
	}
}
