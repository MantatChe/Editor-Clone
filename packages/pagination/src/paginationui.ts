// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { PAGINATION_COMMAND, PAGINATION_OVERLAY_CLASS } from './constants.js';
import { renderPaginationOverlay } from './paginationlayout.js';
import PaginationEditing from './paginationediting.js';

const PAGINATION_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
	'<rect x="4" y="3" width="12" height="14" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
	'<path d="M4 8h12M4 13h12" stroke="currentColor" stroke-width="1" stroke-dasharray="2 2"/>' +
	'</svg>';

/** Registers the pagination toolbar toggle and overlay DOM lifecycle. */
export default class PaginationUI extends Plugin {
	static override readonly pluginName = 'PaginationUI';
	static override readonly requires = [PaginationEditing];

	private _overlay: HTMLElement | null = null;
	private _resizeObserver: ResizeObserver | null = null;
	private _unsubscribeLayout: (() => void) | null = null;
	private _unsubscribeVisibility: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(PAGINATION_COMMAND);
		if (!ui || !command) return;

		const label = editor.t('Pagination');
		ui.componentFactory.add(PAGINATION_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: PAGINATION_ICON,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(PAGINATION_COMMAND);
			});
			return button;
		});
	}

	override afterInit(): void {
		const controller = this._getEditing()?.controller;
		if (!controller) return;

		this._unsubscribeLayout = controller.onLayoutChange(metrics => {
			if (!this._overlay || !metrics) return;
			renderPaginationOverlay(this._overlay, metrics);
		});
		this._unsubscribeVisibility = controller.onVisibilityChange(visible => {
			if (visible) this._mountOverlay();
			else this._unmountOverlay();
		});
	}

	private _getEditing(): PaginationEditing | null {
		return (this.editor.plugins.get(PaginationEditing) as PaginationEditing | undefined) ?? null;
	}

	private _mountOverlay(): void {
		if (this._overlay) return;
		const editable = this._resolveEditableElement();
		if (!editable?.parentElement) return;

		const host = editable.parentElement;
		if (getComputedStyle(host).position === 'static') {
			host.style.position = 'relative';
		}

		const overlay = document.createElement('div');
		overlay.className = PAGINATION_OVERLAY_CLASS;
		overlay.setAttribute('aria-hidden', 'true');
		host.insertBefore(overlay, editable.nextSibling);
		this._overlay = overlay;

		this._resizeObserver = new ResizeObserver(() => {
			this._getEditing()?.controller.scheduleLayoutRefresh();
		});
		this._resizeObserver.observe(editable);

		const metrics = this._getEditing()?.controller.refreshLayout();
		if (metrics) renderPaginationOverlay(overlay, metrics);
	}

	private _unmountOverlay(): void {
		this._resizeObserver?.disconnect();
		this._resizeObserver = null;
		if (this._overlay) {
			this._overlay.remove();
			this._overlay = null;
		}
	}

	private _resolveEditableElement(): HTMLElement | null {
		const ui = getEditorUI(this.editor) as {
			view?: { editableView?: { element?: HTMLElement | null } };
		} | null;
		return ui?.view?.editableView?.element ?? null;
	}

	override destroy(): void {
		this._unmountOverlay();
		this._unsubscribeLayout?.();
		this._unsubscribeVisibility?.();
		super.destroy();
	}
}
