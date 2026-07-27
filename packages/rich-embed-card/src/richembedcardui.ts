// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';
import { RICH_EMBED_CARD_COMMAND } from './constants.js';
import RichEmbedCardEditing from './richembedcardediting.js';
import RichEmbedCardDialogView, { type RichEmbedCardDialogExecuteValue } from './richembedcarddialogview.js';

interface SelectionSnapshot {
	readonly ranges: readonly model.Range[];
	readonly backward: boolean;
	readonly attributes: readonly [string, unknown][];
}

/** Registers the rich embed card toolbar dialog. */
export default class RichEmbedCardUI extends Plugin {
	static override readonly pluginName = 'RichEmbedCardUI';
	static override readonly requires = [RichEmbedCardEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(RICH_EMBED_CARD_COMMAND);
		if (!ui || !command) return;

		ui.componentFactory.add(RICH_EMBED_CARD_COMMAND, locale => {
			const dialog = new RichEmbedCardDialogView(locale);
			let selectionSnapshot: SelectionSnapshot | null = null;
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value');
			dialog.on('open', () => {
				command.refresh();
				dialog.set('value', command.value);
				selectionSnapshot = captureSelectionSnapshot(editor);
			});
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const payload = value as RichEmbedCardDialogExecuteValue;
				restoreSelectionSnapshot(editor, selectionSnapshot);
				selectionSnapshot = null;
				void editor.execute(RICH_EMBED_CARD_COMMAND, payload);
			});
			return dialog;
		});
	}
}

function captureSelectionSnapshot(editor: Editor): SelectionSnapshot | null {
	const selection = editor.model.selection;
	const ranges = [...selection.getRanges()].map(range => new model.Range(range.start, range.end));
	if (ranges.length === 0) return null;
	return { ranges, backward: selection.isBackward, attributes: [...selection.getAttributes()] };
}

function restoreSelectionSnapshot(editor: Editor, snapshot: SelectionSnapshot | null): boolean {
	if (!snapshot) return false;
	try {
		editor.model.change(writer => {
			writer.setSelection([...snapshot.ranges], { backward: snapshot.backward });
			for (const [key] of [...editor.model.selection.getAttributes()]) writer.removeSelectionAttribute(key);
			for (const [key, value] of snapshot.attributes) writer.setSelectionAttribute(key, value);
		});
		return true;
	} catch {
		return false;
	}
}
