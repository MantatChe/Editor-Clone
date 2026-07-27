// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import { View } from '@editor-clone/ui';
import type { EditorView } from '@codemirror/view';
import { createCodeMirrorView } from './codemirrorhost.js';

/** Modal source editor shell with CodeMirror HTML highlighting. */
export default class EnhancedSourceEditingModalView extends View {
	private _editorHost: HTMLElement | null = null;
	private _error: HTMLElement | null = null;
	private _codeMirror: EditorView | null = null;

	constructor(locale: Locale | undefined) {
		super();
		this.set({ locale, label: 'Enhanced source editing' });
	}

	override focus(): void {
		this._codeMirror?.focus();
	}

	open(initialValue: string): void {
		if (!this.element) this.render();
		if (!this._editorHost) return;

		this._destroyCodeMirror();
		this._codeMirror = createCodeMirrorView(this._editorHost, initialValue);
		this.element!.hidden = false;
		this._clearError();
		this.focus();
	}

	close(): void {
		if (this.element) this.element.hidden = true;
		this._destroyCodeMirror();
		this._clearError();
	}

	isOpen(): boolean {
		return this.element ? !this.element.hidden : false;
	}

	getValue(): string {
		return this._codeMirror?.state.doc.toString() ?? '';
	}

	setValue(value: string): void {
		if (!this._codeMirror) return;
		this._codeMirror.dispatch({
			changes: { from: 0, to: this._codeMirror.state.doc.length, insert: value },
		});
	}

	showError(message: string): void {
		if (this._error) this._error.textContent = message;
	}

	protected override createElement(): HTMLElement {
		const root = document.createElement('div');
		root.hidden = true;
		root.className = 'ck ck-enhanced-source-editing-modal';
		root.setAttribute('role', 'dialog');
		root.setAttribute('aria-modal', 'true');
		Object.assign(root.style, {
			position: 'fixed',
			inset: '0',
			zIndex: '10000',
			display: 'grid',
			placeItems: 'center',
			background: 'rgba(0, 0, 0, 0.35)',
		});

		const panel = document.createElement('div');
		panel.className = 'ck ck-enhanced-source-editing-modal__panel';
		Object.assign(panel.style, {
			width: 'min(960px, calc(100vw - 32px))',
			maxHeight: 'calc(100vh - 32px)',
			background: '#fff',
			border: '1px solid #ccc',
			borderRadius: '4px',
			boxShadow: '0 8px 24px rgba(0,0,0,.18)',
			display: 'grid',
			gridTemplateRows: 'auto 1fr auto auto',
			overflow: 'hidden',
		});

		const header = document.createElement('div');
		header.textContent = 'Source editing';
		Object.assign(header.style, {
			padding: '12px 16px',
			borderBottom: '1px solid #ddd',
			fontWeight: '600',
		});

		const editorHost = document.createElement('div');
		editorHost.className = 'ck ck-enhanced-source-editing-modal__editor';
		Object.assign(editorHost.style, {
			minHeight: '280px',
			overflow: 'hidden',
		});
		this._editorHost = editorHost;

		const error = document.createElement('div');
		error.className = 'ck ck-enhanced-source-editing-modal__error';
		error.setAttribute('role', 'alert');
		Object.assign(error.style, {
			padding: '8px 16px',
			color: '#b00020',
			minHeight: '1.25em',
		});
		this._error = error;

		const footer = document.createElement('div');
		Object.assign(footer.style, {
			display: 'flex',
			justifyContent: 'flex-end',
			gap: '8px',
			padding: '12px 16px',
			borderTop: '1px solid #ddd',
		});

		const cancel = document.createElement('button');
		cancel.type = 'button';
		cancel.textContent = 'Cancel';
		cancel.className = 'ck ck-button';
		cancel.addEventListener('click', () => this.fire('cancel'));

		const apply = document.createElement('button');
		apply.type = 'button';
		apply.textContent = 'Apply';
		apply.className = 'ck ck-button ck-button-action';
		apply.addEventListener('click', () => this.fire('apply', this.getValue()));

		footer.append(cancel, apply);
		panel.append(header, editorHost, error, footer);
		root.append(panel);
		return root;
	}

	override destroy(): void {
		this._destroyCodeMirror();
		super.destroy();
	}

	private _destroyCodeMirror(): void {
		this._codeMirror?.destroy();
		this._codeMirror = null;
	}

	private _clearError(): void {
		if (this._error) this._error.textContent = '';
	}
}
