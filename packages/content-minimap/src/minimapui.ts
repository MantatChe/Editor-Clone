// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { CONTENT_MINIMAP_COMMAND, CONTENT_MINIMAP_PANEL_CLASS } from './constants.js';
import { renderMinimapPreview, scrollTopFromMinimapClick, updateViewportIndicator } from './minimaplayout.js';
import ContentMinimapEditing from './minimapediting.js';

const CONTENT_MINIMAP_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
	'<rect x="3" y="3" width="8" height="14" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
	'<rect x="13" y="5" width="4" height="10" rx="0.5" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
	'<rect x="13.5" y="7" width="3" height="2.5" rx="0.5" fill="currentColor" opacity="0.35"/>' +
	'</svg>';

/** Registers the toolbar toggle and sidebar minimap panel lifecycle. */
export default class ContentMinimapUI extends Plugin {
	static override readonly pluginName = 'ContentMinimapUI';
	static override readonly requires = [ContentMinimapEditing];

	private _panel: HTMLElement | null = null;
	private _viewport: HTMLElement | null = null;
	private _preview: HTMLElement | null = null;
	private _indicator: HTMLElement | null = null;
	private _resizeObserver: ResizeObserver | null = null;
	private _unsubscribeLayout: (() => void) | null = null;
	private _unsubscribeVisibility: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(CONTENT_MINIMAP_COMMAND);
		if (!ui || !command) return;

		const label = editor.t('Content minimap');
		ui.componentFactory.add(CONTENT_MINIMAP_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: CONTENT_MINIMAP_ICON,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(CONTENT_MINIMAP_COMMAND);
			});
			return button;
		});
	}

	override afterInit(): void {
		const controller = this._getEditing()?.controller;
		if (!controller) return;

		this._unsubscribeLayout = controller.onLayoutChange(metrics => {
			this._renderMetrics(metrics);
		});
		this._unsubscribeVisibility = controller.onVisibilityChange(visible => {
			if (visible) this._mountPanel();
			else this._unmountPanel();
		});
	}

	private _getEditing(): ContentMinimapEditing | null {
		return (this.editor.plugins.get(ContentMinimapEditing) as ContentMinimapEditing | undefined) ?? null;
	}

	private _mountPanel(): void {
		if (this._panel) return;
		const editable = this._resolveEditableElement();
		if (!editable?.parentElement) return;

		const panel = document.createElement('div');
		panel.className = CONTENT_MINIMAP_PANEL_CLASS;
		panel.setAttribute('role', 'navigation');
		panel.setAttribute('aria-label', this.editor.t('Content minimap'));

		const title = document.createElement('div');
		title.className = `${CONTENT_MINIMAP_PANEL_CLASS}__title`;
		title.textContent = this.editor.t('Minimap');
		panel.appendChild(title);

		const viewport = document.createElement('div');
		viewport.className = `${CONTENT_MINIMAP_PANEL_CLASS}__viewport`;
		viewport.addEventListener('click', event => this._handleViewportClick(event));
		panel.appendChild(viewport);

		const preview = document.createElement('div');
		preview.className = `${CONTENT_MINIMAP_PANEL_CLASS}__preview`;
		viewport.appendChild(preview);

		const indicator = document.createElement('div');
		indicator.className = `${CONTENT_MINIMAP_PANEL_CLASS}__indicator`;
		viewport.appendChild(indicator);

		const host = editable.parentElement;
		host.style.display = host.style.display || 'flex';
		host.insertBefore(panel, editable.nextSibling);

		this._panel = panel;
		this._viewport = viewport;
		this._preview = preview;
		this._indicator = indicator;

		this._resizeObserver = new ResizeObserver(() => {
			this._getEditing()?.controller.scheduleLayoutRefresh();
		});
		this._resizeObserver.observe(editable);

		const metrics = this._getEditing()?.controller.refreshLayout();
		this._renderMetrics(metrics ?? null);
	}

	private _unmountPanel(): void {
		this._resizeObserver?.disconnect();
		this._resizeObserver = null;
		if (this._panel) {
			this._panel.remove();
			this._panel = null;
			this._viewport = null;
			this._preview = null;
			this._indicator = null;
		}
	}

	private _renderMetrics(metrics: import('./minimaplayout.js').MinimapMetrics | null): void {
		if (!this._preview || !this._indicator || !this._viewport || !metrics) return;
		const editable = this._resolveEditableElement();
		if (!editable) return;

		renderMinimapPreview(this._preview, editable, metrics);
		updateViewportIndicator(this._indicator, metrics);
		this._viewport.style.height = `${Math.min(metrics.contentHeight, 480)}px`;
	}

	private _handleViewportClick(event: MouseEvent): void {
		const controller = this._getEditing()?.controller;
		const metrics = controller?.lastMetrics;
		const viewport = this._viewport;
		if (!controller || !metrics || !viewport) return;

		const rect = viewport.getBoundingClientRect();
		const clickY = event.clientY - rect.top + viewport.scrollTop;
		const scrollTop = scrollTopFromMinimapClick(clickY, metrics);
		controller.scrollToPosition(scrollTop);
	}

	private _resolveEditableElement(): HTMLElement | null {
		const ui = getEditorUI(this.editor) as {
			view?: { editableView?: { element?: HTMLElement | null } };
		} | null;
		return ui?.view?.editableView?.element ?? null;
	}

	override destroy(): void {
		this._unmountPanel();
		this._unsubscribeLayout?.();
		this._unsubscribeVisibility?.();
		super.destroy();
	}
}
