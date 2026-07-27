// SPDX-License-Identifier: MIT

import { ModalView } from '@editor-clone/ui';
import type { Locale } from '@editor-clone/utils';
import type { ClipboardAccessFailureReason } from './clipboardaccess.js';

/** Accessible recovery guidance shown when explicit browser clipboard access fails. */
export default class ClipboardAccessDialogView extends ModalView {
	private _reason: ClipboardAccessFailureReason = 'clipboard-api-unavailable';
	private _message: HTMLParagraphElement | null = null;

	constructor(locale?: Locale) {
		super({
			title: 'Clipboard access required',
			label: 'Clipboard access required',
			locale,
		});
	}

	showFailure(reason: ClipboardAccessFailureReason): void {
		this._reason = reason;
		if (!this.element) this.render();
		this._syncMessage();
		this.open();
	}

	override render(): void {
		if (this.isRendered) return;
		super.render();
		const element = this.element;
		if (!element) return;
		element.dataset.editorCloneClipboardAccessDialog = 'true';

		const heading = element.ownerDocument.createElement('h2');
		heading.textContent = 'Clipboard access required';
		heading.style.margin = '0 0 0.75rem';
		heading.style.fontSize = '1.125rem';

		const message = element.ownerDocument.createElement('p');
		message.style.margin = '0 0 1rem';
		this._message = message;
		this._syncMessage();

		const close = element.ownerDocument.createElement('button');
		close.type = 'button';
		close.textContent = 'Close';
		close.addEventListener('click', () => this.close());

		element.append(heading, message, close);
	}

	private _syncMessage(): void {
		if (!this._message) return;
		this._message.textContent =
			this._reason === 'permission-denied'
				? 'The browser denied clipboard access. Allow clipboard permission for this site, then try Paste again. You can also press Ctrl+V (⌘V on macOS).'
				: this._reason === 'clipboard-api-unavailable'
					? 'This browser does not provide direct clipboard access. Press Ctrl+V (⌘V on macOS) to paste.'
					: 'The clipboard could not be read. Try Paste again, or press Ctrl+V (⌘V on macOS).';
	}
}
