// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { DOCUMENT_OUTLINE_COMMAND, DOCUMENT_OUTLINE_ICON, DOCUMENT_OUTLINE_PANEL_CLASS } from './constants.js';
import type { OutlineEntry } from './outlineentries.js';
import DocumentOutlineEditing from './outlineediting.js';

/**
 * Registers the toolbar toggle and manages the sidebar DOM panel lifecycle.
 * The panel is rendered as a sibling of the editing host when visible.
 */
export default class DocumentOutlineUI extends Plugin {
	static override readonly pluginName = 'DocumentOutlineUI';
	static override readonly requires = [DocumentOutlineEditing];

	private _panel: HTMLElement | null = null;
	private _unsubscribeUpdate: (() => void) | null = null;
	private _unsubscribeVisibility: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(DOCUMENT_OUTLINE_COMMAND);
		if (!ui || !command) return;

		const label = editor.t('Document outline');
		ui.componentFactory.add(DOCUMENT_OUTLINE_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: DOCUMENT_OUTLINE_ICON,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(DOCUMENT_OUTLINE_COMMAND);
			});
			return button;
		});
	}

	override afterInit(): void {
		const controller = this._getEditing()?.controller;
		if (!controller) return;

		this._unsubscribeUpdate = controller.onUpdate(entries => {
			this._renderEntries(entries);
		});
		this._unsubscribeVisibility = controller.onVisibilityChange(visible => {
			if (visible) {
				this._mountPanel();
			} else {
				this._unmountPanel();
			}
		});
	}

	private _getEditing(): DocumentOutlineEditing | null {
		return (this.editor.plugins.get(DocumentOutlineEditing) as DocumentOutlineEditing | undefined) ?? null;
	}

	private _mountPanel(): void {
		if (this._panel) return;

		const editableEl = this._resolveEditableElement();
		if (!editableEl) return;

		const panel = document.createElement('div');
		panel.className = DOCUMENT_OUTLINE_PANEL_CLASS;
		panel.setAttribute('role', 'navigation');
		panel.setAttribute('aria-label', this.editor.t('Document outline'));

		const title = document.createElement('div');
		title.className = `${DOCUMENT_OUTLINE_PANEL_CLASS}__title`;
		title.textContent = this.editor.t('Outline');
		panel.appendChild(title);

		const list = document.createElement('ul');
		list.className = `${DOCUMENT_OUTLINE_PANEL_CLASS}__list`;
		panel.appendChild(list);

		const host = editableEl.parentElement;
		if (host) {
			host.style.display = host.style.display || 'flex';
			host.insertBefore(panel, editableEl.nextSibling);
		}
		this._panel = panel;

		const controller = this._getEditing()?.controller;
		if (controller) {
			this._renderEntries(controller.entries);
		}
	}

	private _unmountPanel(): void {
		if (!this._panel) return;
		this._panel.remove();
		this._panel = null;
	}

	private _renderEntries(entries: readonly OutlineEntry[]): void {
		if (!this._panel) return;
		const list = this._panel.querySelector(`.${DOCUMENT_OUTLINE_PANEL_CLASS}__list`);
		if (!list) return;
		list.innerHTML = '';

		if (entries.length === 0) {
			const empty = document.createElement('li');
			empty.className = `${DOCUMENT_OUTLINE_PANEL_CLASS}__empty`;
			empty.textContent = this.editor.t('No headings');
			list.appendChild(empty);
			return;
		}

		const controller = this._getEditing()?.controller;
		for (const entry of entries) {
			const item = document.createElement('li');
			item.className = `${DOCUMENT_OUTLINE_PANEL_CLASS}__item ${DOCUMENT_OUTLINE_PANEL_CLASS}__item--level-${entry.level}`;
			item.textContent = entry.text || this.editor.t('Untitled');
			item.title = entry.text;
			item.addEventListener('click', () => {
				controller?.scrollToHeading(entry.element);
			});
			list.appendChild(item);
		}
	}

	private _resolveEditableElement(): HTMLElement | null {
		const ui = getEditorUI(this.editor) as {
			view?: { editableView?: { element?: HTMLElement | null } };
		} | null;
		return ui?.view?.editableView?.element ?? null;
	}

	override destroy(): void {
		this._unmountPanel();
		this._unsubscribeUpdate?.();
		this._unsubscribeVisibility?.();
		super.destroy();
	}
}
