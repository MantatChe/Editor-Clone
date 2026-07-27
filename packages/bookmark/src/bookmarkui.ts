// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import BookmarkEditing from './bookmarkediting.js';
import BookmarkDialogView, { type BookmarkDialogExecuteValue } from './bookmarkdialogview.js';

/** Registers the bookmark toolbar dialog. */
export default class BookmarkUI extends Plugin {
	static override readonly pluginName = 'BookmarkUI';
	static override readonly requires = [BookmarkEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('bookmark');
		if (!ui || !command) return;

		ui.componentFactory.add('bookmark', locale => {
			const dialog = new BookmarkDialogView(locale);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value');
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('bookmark', value as BookmarkDialogExecuteValue);
			});
			return dialog;
		});
	}
}
