// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import { priorities } from '@editor-clone/utils';
import LinkDialogView, { type LinkDialogExecuteValue } from './linkdialogview.js';
import LinkEditing from './linkediting.js';

const UNLINK_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M8.2 6.2l1-1a3.1 3.1 0 0 1 4.4 4.4l-.7.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M11.8 13.8l-1 1a3.1 3.1 0 0 1-4.4-4.4l.7-.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M5 5l10 10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

/** Registers toolbar and Ctrl+K link dialog wiring. */
export default class LinkUI extends Plugin {
	static override readonly pluginName = 'LinkUI';
	static override readonly requires = [LinkEditing];

	private _dialog: LinkDialogView | null = null;
	private _dialogClaimedByFactory = false;
	private _savedSelection: model.Range[] | null = null;
	private _manualDecorators: readonly import('./decorators/linkdecoratorconfig.js').NormalizedLinkManualDecorator[] = [];

	get formView(): LinkDialogView {
		return this._getOrCreateDialog();
	}

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('link');
		const unlinkCommand = editor.commands.get('unlink');
		if (!ui || !command) return;
		const linkEditing = editor.plugins.get('LinkEditing') as LinkEditing | undefined;
		this._manualDecorators = linkEditing?.decorators.manual ?? [];

		ui.componentFactory.add('link', locale => this._createToolbarDialog(locale));

		if (unlinkCommand) {
			ui.componentFactory.add('unlink', locale => {
				const button = new ButtonView(locale);
				const label = editor.t('Unlink');
				button.set({
					label,
					icon: UNLINK_ICON,
					tooltip: label,
				});
				button.bind('isEnabled').to(unlinkCommand, 'isEnabled');
				button.on('execute', () => {
					if (editor.editing.view.isComposing) return;
					editor.execute('unlink');
					this._savedSelection = null;
				});
				return button;
			});
		}

		editor.keystrokes.set(
			'Ctrl+K',
			(_event, cancel) => {
				if (!command.isEnabled) return;
				this.openDialog();
				cancel();
			},
			{ priority: priorities.high },
		);

		this.listenTo(
			editor.editing.view,
			'click',
			(_evt, ...args) => {
				const event = args[0] as MouseEvent;
				const target = event.target;
				if (!(target instanceof Element) || !target.closest('a[href]')) return;

				command.refresh();
				const value = command.value as { readonly href?: unknown } | null;
				if (!command.isEnabled || typeof value?.href !== 'string' || !value.href) return;

				event.preventDefault();
				this.openDialog();
			},
			{ priority: priorities.low },
		);
	}

	openDialog(): void {
		this._rememberSelection();
		this._getOrCreateDialog().open(collectBookmarkIds(this.editor.model));
	}

	private _getOrCreateDialog(locale = this.editor.locale): LinkDialogView {
		if (this._dialog && !this._dialog.isDestroyed) return this._dialog;
		this._dialog = this._createDialog(locale);
		this._dialogClaimedByFactory = false;
		return this._dialog;
	}

	private _createToolbarDialog(locale = this.editor.locale): LinkDialogView {
		const primary = this._getOrCreateDialog(locale);
		if (!this._dialogClaimedByFactory) {
			this._dialogClaimedByFactory = true;
			return primary;
		}
		return this._createDialog(locale);
	}

	private _createDialog(locale = this.editor.locale): LinkDialogView {
		const editor = this.editor;
		const command = editor.commands.get('link');
		const dialog = new LinkDialogView(locale, this._manualDecorators, {
			queryParameters: editor.config.get('link.queryParameters') as
				| boolean
				| import('./linkdialogview.js').LinkQueryParametersFieldConfig
				| undefined,
			linkList: editor.config.get('link.list') as
				| import('./linkdialogview.js').LinkListSource
				| undefined,
			upload: editor.config.get('link.upload') as
				| import('./linkdialogview.js').LinkDocumentUploadOptions
				| undefined,
		});
		if (command) {
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value');
		}
		dialog.on('execute', (_info, value) => {
			if (editor.editing.view.isComposing) return;
			const payload = value as LinkDialogExecuteValue;
			this._restoreSavedSelection();
			editor.execute('link', payload);
			this._savedSelection = null;
		});
		dialog.on('requestBookmarks', () => {
			this._rememberSelection();
			dialog.setBookmarks(collectBookmarkIds(editor.model));
		});
		dialog.on('close', () => {
			if (editor.editing.view.isComposing) return;
			this._restoreSavedSelection();
			focusEditable(editor);
		});
		dialog.on('unlink', () => {
			if (editor.editing.view.isComposing) return;
			this._restoreSavedSelection();
			editor.execute('unlink');
			this._savedSelection = null;
		});
		return dialog;
	}

	private _rememberSelection(): void {
		this._savedSelection = [...this.editor.model.selection.getRanges()].map(
			range => new model.Range(range.start, range.end),
		);
	}

	private _restoreSavedSelection(): void {
		const saved = this._savedSelection;
		if (!saved?.length) return;
		this.editor.model.change(writer => {
			writer.setSelection(saved);
		});
	}
}

export function collectBookmarkIds(document: model.Document): string[] {
	const root = document.getRoot('main');
	if (!root) return [];
	const ids = new Set<string>();
	walk(root, node => {
		if (node instanceof model.Element) {
			const id = node.getAttribute('bookmarkId');
			if (typeof id === 'string' && id) ids.add(id);
		}
	});
	return [...ids].sort((a, b) => a.localeCompare(b));
}

function walk(parent: model.Element | model.DocumentFragment, visitor: (node: model.Node) => void): void {
	for (const child of parent.getChildren()) {
		visitor(child);
		if (child instanceof model.Element) walk(child, visitor);
	}
}

function focusEditable(editor: object): void {
	const editable = resolveEditableElement(editor);
	if (!editable) return;
	const previousTabIndex = editable.getAttribute('tabindex');
	if (!editable.hasAttribute('tabindex')) editable.setAttribute('tabindex', '-1');
	editable.focus({ preventScroll: true });
	if (previousTabIndex === null) editable.removeAttribute('tabindex');
	else editable.setAttribute('tabindex', previousTabIndex);
}

function resolveEditableElement(editor: object): HTMLElement | null {
	const candidate = editor as {
		readonly ui?: {
			readonly view?: {
				readonly editable?: { readonly element?: unknown };
				readonly editableView?: { readonly element?: unknown };
			};
		};
	};
	const element = candidate.ui?.view?.editableView?.element ?? candidate.ui?.view?.editable?.element;
	return element instanceof HTMLElement ? element : null;
}
