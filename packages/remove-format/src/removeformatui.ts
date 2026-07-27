// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import RemoveFormatEditing from './removeformatediting.js';
import { REMOVE_FORMAT_ICON_SVG } from './removeformaticon.js';

/** Registers the `removeFormat` toolbar button. */
export default class RemoveFormatUI extends Plugin {
	static override readonly pluginName = 'RemoveFormatUI';
	static override readonly requires = [RemoveFormatEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('removeFormat');
		if (!command) return;

		ui.componentFactory.add('removeFormat', locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Remove format');
			button.set({
				label,
				icon: REMOVE_FORMAT_ICON_SVG,
				tooltip: label,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('removeFormat');
			});
			return button;
		});
	}
}
