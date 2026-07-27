// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { MATH_COMMAND } from './constants.js';
import { readMathEditorConfig } from './mathconfig.js';
import MathEditing from './mathediting.js';
import MathDialogView, { type MathDialogExecuteValue } from './mathdialogview.js';

/** Registers the formula source editor toolbar dialog. */
export default class MathUI extends Plugin {
	static override readonly pluginName = 'MathUI';
	static override readonly requires = [MathEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(MATH_COMMAND);
		if (!ui || !command) return;
		const dialogConfig = readMathEditorConfig(editor);

		ui.componentFactory.add(MATH_COMMAND, locale => {
			const dialog = new MathDialogView(locale, dialogConfig);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value');
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute(MATH_COMMAND, value as MathDialogExecuteValue);
			});
			return dialog;
		});
	}
}
