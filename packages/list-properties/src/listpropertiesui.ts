// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import ListPropertiesDialogView from './listpropertiesdialogview.js';
import ListPropertiesEditing from './listpropertiesediting.js';

/** Registers the numbered-list properties popover. */
export default class ListPropertiesUI extends Plugin {
	static override readonly pluginName = 'ListPropertiesUI';
	static override readonly requires = [ListPropertiesEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('listProperties');
		if (!ui || !command) return;

		ui.componentFactory.add('listProperties', locale => {
			const dialog = new ListPropertiesDialogView(locale);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.bind('value').to(command, 'value', value => {
				const listStyleCommand = editor.commands.get('listStyle');
				listStyleCommand?.refresh();
				return {
					...((value as Record<string, unknown> | null | undefined) ?? { start: null, reversed: false }),
					style: listStyleCommand?.value ?? null,
				};
			});
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('listProperties', value);
			});
			return dialog;
		});
	}
}
