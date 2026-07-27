// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import ImageLinkDialogView, { type ImageLinkDialogExecuteValue } from './imagelinkdialogview.js';
import ImageLinkEditing from './imagelinkediting.js';

/** Registers the image link toolbar balloon. */
export default class ImageLinkUI extends Plugin {
	static override readonly pluginName = 'ImageLinkUI';
	static override readonly requires = [ImageLinkEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('linkImage');
		if (!ui || !command) return;

		ui.componentFactory.add('linkImage', locale => {
			const dialog = new ImageLinkDialogView(locale);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value');
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const payload = value as ImageLinkDialogExecuteValue;
				editor.execute('linkImage', { href: payload.href });
			});
			dialog.on('unlink', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('linkImage', { href: null });
			});
			return dialog;
		});
	}
}
