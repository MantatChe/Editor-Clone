// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { Observable } from '@editor-clone/utils';
import { getEditorUI } from '@editor-clone/paragraph';
import EnhancedSourceEditingModalView from './enhancedsourceeditingmodalview.js';
import { validateHtmlSource } from './validatehtmlsource.js';

/** Opens the enhanced source modal and applies validated HTML through setData(). */
export default class EnhancedSourceEditingController extends Observable {
	private _modal: EnhancedSourceEditingModalView | null = null;
	private _mountRoot: HTMLElement | null = null;

	constructor(private readonly _editor: Editor) {
		super();
		this.set('isOpen', false);
	}

	get isOpen(): boolean {
		return Boolean(this.get('isOpen'));
	}

	get modalView(): EnhancedSourceEditingModalView | null {
		return this._modal;
	}

	get hasHost(): boolean {
		return this._resolveMountRoot() !== null;
	}

	open(): void {
		const mountRoot = this._resolveMountRoot();
		if (!mountRoot || this.isOpen) return;

		if (!this._modal) {
			this._modal = new EnhancedSourceEditingModalView(this._editor.locale);
			this._modal.render();
			this._modal.on('apply', (_evt, value) => this._apply(String(value ?? '')));
			this._modal.on('cancel', () => this.close());
			mountRoot.appendChild(this._modal.element!);
			this._mountRoot = mountRoot;
		}

		this._modal.open(this._editor.getData());
		this.set('isOpen', true);
	}

	close(): void {
		if (!this._modal || !this.isOpen) return;
		this._modal.close();
		this.set('isOpen', false);
	}

	toggle(): void {
		if (this.isOpen) this.close();
		else this.open();
	}

	destroy(): void {
		this._modal?.destroy();
		this._modal = null;
		this._mountRoot = null;
		this.set('isOpen', false);
		this.stopListening();
	}

	private _apply(source: string): void {
		const validation = validateHtmlSource(source);
		if (!validation.valid) {
			this._modal?.showError(validation.message ?? 'Invalid HTML source.');
			return;
		}
		this._editor.setData(source);
		this.close();
	}

	private _resolveMountRoot(): HTMLElement | null {
		const ui = getEditorUI(this._editor) as { view?: { element?: HTMLElement | null } } | null;
		const ownerDocument = ui?.view?.element?.ownerDocument ?? globalThis.document ?? null;
		return ownerDocument?.body ?? ui?.view?.element ?? null;
	}
}
