// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import ImageAltDialogView, { type ImageAltDialogExecuteValue } from './imagealtdialogview.js';
import ImageAltEditing from './imagealtediting.js';
import { readImageAltConfig } from './imagealtconfig.js';

/** Registers the image alt text toolbar dialog. */
export default class ImageAltUI extends Plugin {
	static override readonly pluginName = 'ImageAltUI';
	static override readonly requires = [ImageAltEditing];

	private _dialog: ImageAltDialogView | null = null;

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('imageAltText');
		if (!ui || !command) return;

		ui.componentFactory.add('imageAltText', locale => {
			const dialog = new ImageAltDialogView(locale);
			dialog.setWarnOnMissing(readImageAltConfig(editor).warnOnMissing);
			this._dialog = dialog;
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value');
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const payload = value as ImageAltDialogExecuteValue;
				editor.execute('imageAltText', payload);
			});
			return dialog;
		});
	}

	openDialog(): void {
		this._dialog?.open();
	}
}
