// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import BlockQuoteEditing from './blockquoteediting.js';
import { BLOCK_QUOTE_ICON_SVG } from './blockquoteicon.js';

/** Registers the `blockQuote` toolbar toggle. */
export default class BlockQuoteUI extends Plugin {
	static override readonly pluginName = 'BlockQuoteUI';
	static override readonly requires = [BlockQuoteEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('blockQuote');
		if (!command) return;

		ui.componentFactory.add('blockQuote', locale => {
			const button = new ToggleButtonView(locale);
			const label = editor.t('Block quote');
			button.set({
				label,
				icon: BLOCK_QUOTE_ICON_SVG,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('blockQuote');
			});
			return button;
		});
	}
}
