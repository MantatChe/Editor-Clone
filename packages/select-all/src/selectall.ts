// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import { getEnvKeystroke } from '@editor-clone/utils';
import SelectAllCommand from './selectallcommand.js';
import { SELECT_ALL_ICON_SVG } from './selectallicon.js';

export default class SelectAll extends Plugin {
	static override readonly pluginName = 'SelectAll';

	override init(): void {
		const editor = this.editor;
		editor.addCommand('selectAll', new SelectAllCommand());
		editor.keystrokes.set('Ctrl+A', { commandName: 'selectAll' });
		// Playwright and some browser/embedder combinations can dispatch the
		// host "select all" shortcut as a Meta-key event even when the browser
		// reports a non-macOS `navigator.platform`. Registering Meta explicitly
		// keeps the command editor-owned instead of letting the native DOM select
		// a partial cross-widget range.
		editor.keystrokes.set('Meta+A', { commandName: 'selectAll' });

		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('selectAll');
		if (!command) return;

		ui.componentFactory.add('selectAll', locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Select all content');
			button.set({
				label,
				icon: SELECT_ALL_ICON_SVG,
				tooltip: `${label} (${getEnvKeystroke('Ctrl+A')})`,
				keystroke: 'Ctrl+A',
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('selectAll');
			});
			return button;
		});
	}
}
