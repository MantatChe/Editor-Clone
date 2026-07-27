// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { readEmojiConfig } from './config.js';
import { EMOJI_COMMAND } from './constants.js';
import EmojiDialogView from './emojidialogview.js';
import EmojiEditing from './emojiediting.js';
import type { EmojiEntry } from './emojidata.js';

/** Registers the emoji toolbar dialog. */
export default class EmojiUI extends Plugin {
	static override readonly pluginName = 'EmojiUI';
	static override readonly requires = [EmojiEditing];

	override init(): void {
		const editor = this.editor;
		const config = readEmojiConfig(editor);
		if (!config.enabled) return;

		const ui = getEditorUI(editor);
		const command = editor.commands.get(EMOJI_COMMAND);
		if (!ui || !command) return;

		ui.componentFactory.add(EMOJI_COMMAND, locale => {
			const dialog = new EmojiDialogView(locale);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.picker.on('execute', (_info, value, selectedEntry) => {
				if (editor.editing.view.isComposing || !command.isEnabled) return;
				editor.execute(EMOJI_COMMAND, { entry: (selectedEntry ?? value) as EmojiEntry });
				dialog.close();
			});
			return dialog;
		});
	}
}
