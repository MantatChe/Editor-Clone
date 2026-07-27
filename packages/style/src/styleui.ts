// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { DEFAULT_STYLE_VALUE } from './constants.js';
import { readStyleDefinitions } from './styleconfig.js';
import StyleDropdownView from './styledropdownview.js';
import StyleEditing from './styleediting.js';

/** Registers the `style` toolbar dropdown. */
export default class StyleUI extends Plugin {
	static override readonly pluginName = 'StyleUI';
	static override readonly requires = [StyleEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('style');
		if (!command) return;

		ui.componentFactory.add('style', locale => {
			const dropdown = new StyleDropdownView(locale, readStyleDefinitions(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value => (typeof value === 'string' ? value : DEFAULT_STYLE_VALUE));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('style', { value });
				focusEditable(ui);
			});
			return dropdown;
		});
	}
}

function focusEditable(ui: object): void {
	const editable = (ui as { readonly view?: { readonly editableView?: { readonly element?: HTMLElement | null } } })
		.view?.editableView?.element;
	editable?.focus();
}
