// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView, View } from '@editor-clone/ui';
import ImageEditing from './imageediting.js';
import ImageInsertUrlDialogView, {
	type ImageInsertUrlDialogExecuteValue,
} from './insertviaurl/imageinserturldialogview.js';

const CANCEL_UPLOAD_ICON_SVG =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M6 6l8 8M14 6l-8 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

interface ImageUploadFailedPayload {
	readonly status?: unknown;
	readonly message?: unknown;
}

/** Registers the image insertion toolbar dropdown. */
export default class ImageUI extends Plugin {
	static override readonly pluginName = 'ImageUI';
	static override readonly requires = [ImageEditing];

	private _uploadFailureNotification: ImageUploadFailureNotificationView | null = null;

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('insertImage');
		if (!ui || !command) return;
		this.listenTo(editor, 'imageUpload:failed', (_info, ...args) => {
			const payload = args[0] as ImageUploadFailedPayload | undefined;
			if (payload?.status === 'aborted') return;
			this._showUploadFailureNotification(
				ui,
				typeof payload?.message === 'string' && payload.message.trim()
					? payload.message
					: 'Image upload failed.',
			);
		});
		ui.componentFactory.add('insertImage', locale => {
			const dialog = new ImageInsertUrlDialogView(locale);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const payload = value as ImageInsertUrlDialogExecuteValue;
				editor.execute('insertImage', {
					src: transformInsertUrl(editor.config.get('image.insertViaUrl.transformUrl'), payload.src),
					alt: payload.alt,
				});
				focusEditable(ui);
			});
			return dialog;
		});

		const abortCommand = editor.commands.get('abortImageUpload');
		if (!abortCommand) return;
		ui.componentFactory.add('abortImageUpload', locale => {
			const button = new ButtonView(locale);
			button.set({
				label: 'Cancel image upload',
				icon: CANCEL_UPLOAD_ICON_SVG,
				tooltip: 'Cancel image upload',
				class: 'ck-image-upload-cancel-button',
			});
			button.bind('isEnabled').to(abortCommand, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('abortImageUpload');
				focusEditable(ui);
			});
			return button;
		});
	}

	override destroy(): void {
		this._uploadFailureNotification?.destroy();
		this._uploadFailureNotification = null;
		super.destroy();
	}

	private _showUploadFailureNotification(ui: object, message: string): void {
		if (!this._uploadFailureNotification) {
			this._uploadFailureNotification = new ImageUploadFailureNotificationView();
			this._uploadFailureNotification.render();
			const host = resolveNotificationHost(ui);
			if (!host || !this._uploadFailureNotification.element) return;
			host.append(this._uploadFailureNotification.element);
		}
		this._uploadFailureNotification.show(message);
	}
}

class ImageUploadFailureNotificationView extends View {
	private _messageElement: HTMLElement | null = null;
	private _closeButton: HTMLButtonElement | null = null;

	show(message: string): void {
		if (!this.isRendered) this.render();
		if (!this.element || !this._messageElement) return;
		this._messageElement.textContent = message.trim().slice(0, 1000);
		this.element.hidden = false;
		this.element.style.display = 'flex';
		this.element.setAttribute('aria-hidden', 'false');
	}

	override destroy(): void {
		this._closeButton?.removeEventListener('click', this._close);
		this._messageElement = null;
		this._closeButton = null;
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = 'ck ck-image-upload-notification ck-image-upload-notification--error';
		element.dataset.editorCloneImageUploadNotification = 'error';
		element.setAttribute('role', 'alert');
		element.setAttribute('aria-live', 'assertive');
		element.setAttribute('aria-atomic', 'true');
		element.setAttribute('aria-hidden', 'true');
		element.hidden = true;
		Object.assign(element.style, {
			alignItems: 'center',
			background: '#fff4f2',
			border: '1px solid #c43d2f',
			borderRadius: '4px',
			color: '#7d2118',
			display: 'none',
			gap: '0.75rem',
			margin: '0.5rem 0',
			padding: '0.75rem 1rem',
		});

		const message = document.createElement('span');
		message.className = 'ck-image-upload-notification__message';
		message.style.flex = '1';
		element.append(message);

		const close = document.createElement('button');
		close.type = 'button';
		close.className = 'ck-image-upload-notification__close';
		close.setAttribute('aria-label', 'Dismiss image upload error');
		close.textContent = 'Dismiss';
		close.addEventListener('click', this._close);
		element.append(close);
		this._messageElement = message;
		this._closeButton = close;
		return element;
	}

	private readonly _close = (): void => {
		if (!this.element) return;
		this.element.hidden = true;
		this.element.style.display = 'none';
		this.element.setAttribute('aria-hidden', 'true');
	};
}

function resolveNotificationHost(ui: object): HTMLElement | null {
	const view = (
		ui as {
			readonly view?: {
				readonly element?: HTMLElement | null;
				readonly editableView?: { readonly element?: HTMLElement | null };
			};
		}
	).view;
	return (
		view?.element ??
		view?.editableView?.element?.parentElement ??
		view?.editableView?.element ??
		(typeof document === 'undefined' ? null : document.body)
	);
}

function focusEditable(ui: object): void {
	const editable = (ui as { readonly view?: { readonly editableView?: { readonly element?: HTMLElement | null } } })
		.view?.editableView?.element;
	editable?.focus();
}

function transformInsertUrl(transformer: unknown, src: string): string {
	if (typeof transformer !== 'function') return src;
	const transformed = (transformer as (url: string) => unknown)(src);
	return typeof transformed === 'string' && transformed.trim() ? transformed : src;
}
