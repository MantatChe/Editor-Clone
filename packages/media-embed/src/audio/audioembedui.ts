// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getEditorUI } from '@editor-clone/paragraph';
import { AUDIO_EMBED_COMMAND } from './constants.js';
import AudioEmbedEditing from './audioembedediting.js';
import AudioEmbedDialogView, { type AudioEmbedDialogExecuteValue } from './audioembeddialogview.js';

interface SelectionSnapshot {
	readonly ranges: readonly model.Range[];
	readonly backward: boolean;
	readonly attributes: readonly [string, unknown][];
}

/** Registers the audio embed toolbar dialog. */
export default class AudioEmbedUI extends Plugin {
	static override readonly pluginName = 'AudioEmbedUI';
	static override readonly requires = [AudioEmbedEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(AUDIO_EMBED_COMMAND);
		if (!ui || !command) return;

		ui.componentFactory.add(AUDIO_EMBED_COMMAND, locale => {
			const dialog = new AudioEmbedDialogView(locale);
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
				const payload = value as AudioEmbedDialogExecuteValue;
				restoreSelectionSnapshot(editor, selectionSnapshot);
				selectionSnapshot = null;
				editor.execute(AUDIO_EMBED_COMMAND, payload);
			});
			return dialog;
		});
	}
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
		return false;
	}
}
