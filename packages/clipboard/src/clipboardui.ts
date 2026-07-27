// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import ClipboardAccess, { type ClipboardAccessResult } from './clipboardaccess.js';
import ClipboardAccessDialogView from './clipboardaccessdialogview.js';

const PASTE_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M7 4.5h6V3H7v1.5ZM5 4h1v2h8V4h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm2 6h6M7 13h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

interface ClipboardEditorUI {
	readonly view?: { readonly element?: HTMLElement | null };
	readonly ariaLiveAnnouncer?: { announce(message: string, priority?: 'polite' | 'assertive'): void };
}

/** Registers the explicit browser-Clipboard-API Paste toolbar action. */
export default class ClipboardUI extends Plugin {
	static override readonly pluginName = 'ClipboardUI';
	static override readonly requires = [ClipboardAccess];

	private _accessDialog: ClipboardAccessDialogView | null = null;

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('paste');
		if (!ui || !command) return;

		ui.componentFactory.add('paste', locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Paste');
			button.set({
				label,
				icon: PASTE_ICON,
				tooltip: label,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', async () => {
				if (editor.editing.view.isComposing) return;
				const result = (await editor.execute('paste')) as ClipboardAccessResult;
				if (result.status === 'failed') {
					this._showAccessFailure(result.reason, button);
					return;
				}
				if (result.status === 'success') {
					(ui as ClipboardEditorUI).ariaLiveAnnouncer?.announce('Pasted from clipboard');
				}
			});
			return button;
		});
	}

	override destroy(): void {
		this._accessDialog?.destroy();
		this._accessDialog = null;
		super.destroy();
	}

	private _showAccessFailure(
		reason: Extract<ClipboardAccessResult, { status: 'failed' }>['reason'],
		button: ButtonView,
	): void {
		const ui = getEditorUI(this.editor) as (ReturnType<typeof getEditorUI> & ClipboardEditorUI) | null;
		const host =
			ui?.view?.element ??
			button.element?.ownerDocument.body ??
			(typeof document === 'undefined' ? null : document.body);
		if (!host) return;

		if (!this._accessDialog || this._accessDialog.isDestroyed) {
			this._accessDialog = new ClipboardAccessDialogView(this.editor.locale);
			this._accessDialog.render();
		}
		const element = this._accessDialog.element;
		if (element && element.parentElement !== host) host.appendChild(element);
		this._accessDialog.showFailure(reason);
		ui?.ariaLiveAnnouncer?.announce('Clipboard access failed', 'assertive');
	}
}
