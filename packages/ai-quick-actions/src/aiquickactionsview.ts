// SPDX-License-Identifier: MIT

import { View } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { AiQuickActionSession } from './session.js';
import type { AiQuickActionDefinition, AiQuickActionDiffPart } from './types.js';

const ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M10 2l1.7 4.6L16 8.3l-4.3 1.7L10 15l-1.7-5L4 8.3l4.3-1.7L10 2z" fill="currentColor"/><path d="M16 12l.7 1.8 1.8.7-1.8.7L16 17l-.7-1.8-1.8-.7 1.8-.7L16 12z" fill="currentColor"/></svg>';

export interface AiQuickActionsAnchor {
	readonly startPath: readonly number[];
	readonly endPath: readonly number[];
	readonly rect?: DOMRect | null;
}

/** Floating/toolbar view for selection-scoped AI actions. */
export default class AiQuickActionsView extends View {
	private _actions: readonly AiQuickActionDefinition[] = [];
	private _panel: HTMLElement | null = null;
	private _status: HTMLElement | null = null;
	private _preview: HTMLElement | null = null;
	private _languageInput: HTMLInputElement | null = null;
	private _actionList: HTMLElement | null = null;
	private _sessionControls: HTMLElement | null = null;

	constructor(locale: Locale | undefined, actions: readonly AiQuickActionDefinition[]) {
		super();
		this.set({ locale, isEnabled: true, isOpen: false });
		this._actions = actions;
	}

	setActions(actions: readonly AiQuickActionDefinition[]): void {
		this._actions = actions;
		this._renderActions();
	}

	open(anchor?: AiQuickActionsAnchor): void {
		if (!this.element) this.render();
		this.set('isOpen', true);
		this._syncOpenState();
		if (anchor) this.setAnchor(anchor);
	}

	close(): void {
		this.set('isOpen', false);
		this._syncOpenState();
	}

	setAnchor(anchor: AiQuickActionsAnchor): void {
		if (!this.element) this.render();
		if (!this.element) return;
		this.element.dataset.editorCloneAiQuickActionsAnchor = 'selection';
		this.element.dataset.editorCloneAiQuickActionsStart = JSON.stringify(anchor.startPath);
		this.element.dataset.editorCloneAiQuickActionsEnd = JSON.stringify(anchor.endPath);
		if (anchor.rect) {
			Object.assign(this.element.style, {
				position: 'absolute',
				left: `${Math.max(0, anchor.rect.left)}px`,
				top: `${Math.max(0, anchor.rect.bottom + 6)}px`,
			});
		}
	}

	setSession(session: AiQuickActionSession | null): void {
		if (!this.element) this.render();
		this._syncSession(session);
		if (!session) return;
		this.listenTo(session, 'update', () => this._syncSession(session));
	}

	getLanguage(): string | undefined {
		const value = this._languageInput?.value.trim();
		return value || undefined;
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-ai-quick-actions';
		host.setAttribute('role', 'group');
		host.setAttribute('aria-label', 'AI quick actions');
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			alignItems: 'center',
			boxSizing: 'border-box',
			minWidth: '2rem',
			height: '2rem',
			zIndex: '40',
		});

		const trigger = document.createElement('button');
		trigger.type = 'button';
		trigger.className = 'ck ck-button ck-ai-quick-actions__trigger';
		trigger.setAttribute('aria-label', 'AI quick actions');
		trigger.innerHTML = `<span class="ck ck-button__icon">${ICON}</span><span class="ck ck-button__label" aria-hidden="true">AI</span>`;
		Object.assign(trigger.style, buttonStyles());
		trigger.addEventListener('mousedown', event => event.preventDefault());
		trigger.addEventListener('click', event => {
			event.preventDefault();
			if (this.get('isOpen')) this.close();
			else this.open();
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-ai-quick-actions__panel';
		panel.hidden = true;
		panel.addEventListener('mousedown', event => event.preventDefault());
		Object.assign(panel.style, {
			position: 'absolute',
			top: '2.2rem',
			left: '0',
			display: 'none',
			gridTemplateColumns: '1fr',
			gap: '0.45rem',
			minWidth: '18rem',
			maxWidth: '28rem',
			padding: '0.6rem',
			border: '1px solid #ccced1',
			borderRadius: '6px',
			background: '#fff',
			boxShadow: '0 8px 28px rgba(0,0,0,0.18)',
			font: '14px/1.35 system-ui, sans-serif',
		});

		const title = document.createElement('strong');
		title.textContent = 'AI quick actions';
		const actionList = document.createElement('div');
		actionList.className = 'ck-ai-quick-actions__list';
		Object.assign(actionList.style, { display: 'flex', flexWrap: 'wrap', gap: '0.35rem' });

		const languageInput = document.createElement('input');
		languageInput.type = 'text';
		languageInput.placeholder = 'Target language';
		languageInput.setAttribute('aria-label', 'Target language');
		Object.assign(languageInput.style, {
			boxSizing: 'border-box',
			width: '100%',
			height: '1.9rem',
			padding: '0 0.45rem',
			border: '1px solid #ccced1',
			borderRadius: '3px',
		});

		const status = document.createElement('div');
		status.className = 'ck-ai-quick-actions__status';
		status.textContent = 'Select text, then choose an action.';
		Object.assign(status.style, { fontSize: '12px', color: '#555' });

		const preview = document.createElement('div');
		preview.className = 'ck-ai-quick-actions__preview';
		preview.setAttribute('aria-live', 'polite');
		Object.assign(preview.style, {
			display: 'none',
			padding: '0.45rem',
			border: '1px solid #e5e7eb',
			borderRadius: '4px',
			background: '#fafafa',
			whiteSpace: 'pre-wrap',
			maxHeight: '9rem',
			overflow: 'auto',
		});

		const sessionControls = document.createElement('div');
		sessionControls.className = 'ck-ai-quick-actions__session-controls';
		Object.assign(sessionControls.style, { display: 'none', gap: '0.35rem', justifyContent: 'flex-end' });
		const accept = document.createElement('button');
		accept.type = 'button';
		accept.textContent = 'Accept';
		accept.className = 'ck-ai-quick-actions__accept';
		Object.assign(accept.style, actionButtonStyles());
		accept.addEventListener('click', event => {
			event.preventDefault();
			this.fire('accept');
		});
		const reject = document.createElement('button');
		reject.type = 'button';
		reject.textContent = 'Reject';
		reject.className = 'ck-ai-quick-actions__reject';
		Object.assign(reject.style, actionButtonStyles());
		reject.addEventListener('click', event => {
			event.preventDefault();
			this.fire('reject');
		});
		sessionControls.append(reject, accept);

		panel.append(title, actionList, languageInput, status, preview, sessionControls);
		host.append(trigger, panel);
		this._panel = panel;
		this._status = status;
		this._preview = preview;
		this._languageInput = languageInput;
		this._actionList = actionList;
		this._sessionControls = sessionControls;
		this._renderActions();
		this._syncOpenState();
		return host;
	}

	private _renderActions(): void {
		if (!this._actionList) return;
		this._actionList.replaceChildren();
		for (const action of this._actions) {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = action.label;
			button.title = action.description ?? action.label;
			button.dataset.actionId = action.id;
			Object.assign(button.style, actionButtonStyles());
			button.addEventListener('click', event => {
				event.preventDefault();
				this.fire('execute', { actionId: action.id, language: this.getLanguage() });
			});
			this._actionList.appendChild(button);
		}
	}

	private _syncSession(session: AiQuickActionSession | null): void {
		if (!this._status || !this._preview) return;
		if (!session) {
			this._status.textContent = 'Select text, then choose an action.';
			this._preview.style.display = 'none';
			this._preview.replaceChildren();
			if (this._sessionControls) this._sessionControls.style.display = 'none';
			return;
		}
		this._status.textContent = `AI action ${session.state}`;
		this._preview.style.display = 'block';
		this._preview.replaceChildren(...renderDiff(session.diff));
		if (this._sessionControls) this._sessionControls.style.display = 'flex';
	}

	private _syncOpenState(): void {
		if (!this._panel) return;
		const isOpen = Boolean(this.get('isOpen'));
		this._panel.hidden = !isOpen;
		this._panel.style.display = isOpen ? 'grid' : 'none';
		this._panel.style.pointerEvents = isOpen ? 'auto' : 'none';
	}
}

function renderDiff(parts: readonly AiQuickActionDiffPart[]): Node[] {
	return parts.map(part => {
		const node = document.createElement(part.kind === 'insert' ? 'ins' : part.kind === 'delete' ? 'del' : 'span');
		node.textContent = part.text;
		if (part.kind === 'insert') Object.assign(node.style, { background: '#dcfce7', textDecoration: 'none' });
		if (part.kind === 'delete') Object.assign(node.style, { background: '#fee2e2', color: '#991b1b' });
		return node;
	});
}

function buttonStyles(): Partial<CSSStyleDeclaration> {
	return {
		display: 'inline-flex',
		alignItems: 'center',
		justifyContent: 'center',
		gap: '0.25rem',
		boxSizing: 'border-box',
		minWidth: '2rem',
		height: '2rem',
		padding: '0 0.45rem',
		border: '1px solid #ccced1',
		borderRadius: '2px',
		background: '#fff',
		font: 'inherit',
		cursor: 'pointer',
	};
}

function actionButtonStyles(): Partial<CSSStyleDeclaration> {
	return {
		height: '1.9rem',
		padding: '0 0.55rem',
		border: '1px solid #ccced1',
		borderRadius: '999px',
		background: '#fff',
		font: 'inherit',
		cursor: 'pointer',
	};
}
