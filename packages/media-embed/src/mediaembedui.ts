// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';
import MediaEmbedEditing from './mediaembedediting.js';
import { MEDIA_EMBED_COMMAND } from './constants.js';
import { resolveMediaEmbedForEditor } from './mediaproviders.js';
import MediaEmbedDialogView, { type MediaEmbedDialogExecuteValue } from './mediaembeddialogview.js';

interface SelectionSnapshot {
	readonly ranges: readonly model.Range[];
	readonly backward: boolean;
	readonly attributes: readonly [string, unknown][];
}

/** Registers the media embed toolbar dialog. */
export default class MediaEmbedUI extends Plugin {
	static override readonly pluginName = 'MediaEmbedUI';
	static override readonly requires = [MediaEmbedEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(MEDIA_EMBED_COMMAND);
		if (!ui || !command) return;

		ui.componentFactory.add(MEDIA_EMBED_COMMAND, locale => {
			const dialog = new MediaEmbedDialogView(locale);
			let selectionSnapshot: SelectionSnapshot | null = null;
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.on('open', () => {
				selectionSnapshot = captureSelectionSnapshot(editor);
			});
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const payload = value as MediaEmbedDialogExecuteValue;
				if (!resolveMediaEmbedForEditor(editor, payload.url)) return;
				restoreSelectionSnapshot(editor, selectionSnapshot);
				selectionSnapshot = null;
				editor.execute(MEDIA_EMBED_COMMAND, { url: payload.url });
				focusEditable(ui);
			});
			return dialog;
		});
	}
}

function focusEditable(ui: object): void {
	const editable = (ui as { readonly view?: { readonly editableView?: { readonly element?: HTMLElement | null } } })
		.view?.editableView?.element;
	editable?.focus();
}

function captureSelectionSnapshot(editor: Editor): SelectionSnapshot | null {
	const selection = editor.model.selection;
	const ranges = [...selection.getRanges()].map(range => new model.Range(range.start, range.end));
	if (ranges.length === 0) return null;
	return {
		ranges,
		backward: selection.isBackward,
		attributes: [...selection.getAttributes()],
	};
}

function restoreSelectionSnapshot(editor: Editor, snapshot: SelectionSnapshot | null): boolean {
	if (!snapshot) return false;
	try {
		editor.model.change(writer => {
			writer.setSelection([...snapshot.ranges], { backward: snapshot.backward });
			for (const [key] of [...editor.model.selection.getAttributes()]) {
				writer.removeSelectionAttribute(key);
			}
			for (const [key, value] of snapshot.attributes) {
				writer.setSelectionAttribute(key, value);
			}
		});
		return true;
	} catch {
		// The document may have changed while the dialog was open. In that case,
		// keep the current live selection instead of crashing the toolbar action.
		return false;
	}
}
