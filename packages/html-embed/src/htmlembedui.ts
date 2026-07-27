// SPDX-License-Identifier: MIT

import { Plugin, type Editor } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { HTML_EMBED_COMMAND } from './constants.js';
import HtmlEmbedEditing from './htmlembedediting.js';
import HtmlEmbedDialogView, { type HtmlEmbedDialogExecuteValue } from './htmlembeddialogview.js';

const SOURCE_DIALOG_COMMAND_LOCK_ID = 'html-embed-source-dialog';

/** Registers the HTML embed toolbar dialog. */
export default class HtmlEmbedUI extends Plugin {
	static override readonly pluginName = 'HtmlEmbedUI';
	static override readonly requires = [HtmlEmbedEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(HTML_EMBED_COMMAND);
		if (!ui || !command) return;

		ui.componentFactory.add(HTML_EMBED_COMMAND, locale => {
			const dialog = new HtmlEmbedDialogView(locale);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.on('open', () => setSourceDialogCommandLock(editor, true));
			dialog.on('close', () => setSourceDialogCommandLock(editor, false));
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const payload = value as HtmlEmbedDialogExecuteValue;
				editor.execute(HTML_EMBED_COMMAND, { html: payload.html });
			});
			return dialog;
		});
	}
}

function setSourceDialogCommandLock(editor: Editor, locked: boolean): void {
	for (const [name, command] of editor.commands) {
		if (name === HTML_EMBED_COMMAND) continue;
		if (locked) command.forceDisabled(SOURCE_DIALOG_COMMAND_LOCK_ID);
		else command.clearForceDisabled(SOURCE_DIALOG_COMMAND_LOCK_ID);
	}
}
