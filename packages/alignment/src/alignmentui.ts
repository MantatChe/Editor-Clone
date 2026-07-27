// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import AlignmentEditing from './alignmentediting.js';
import AlignmentDropdownView from './alignmentdropdownview.js';
import { readAlignmentOptions } from './alignmentconfig.js';
import { DEFAULT_ALIGNMENT } from './constants.js';

/** Registers the `alignment` toolbar dropdown. */
export default class AlignmentUI extends Plugin {
	static override readonly pluginName = 'AlignmentUI';
	static override readonly requires = [AlignmentEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('alignment');
		if (!command) return;

		ui.componentFactory.add('alignment', locale => {
			const dropdown = new AlignmentDropdownView(locale, readAlignmentOptions(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value => (typeof value === 'string' ? value : DEFAULT_ALIGNMENT));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('alignment', { value });
			});
			return dropdown;
		});
	}
}
