// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import MultiLevelListEditing from './multilevellistediting.js';

const LEGAL_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M3 5h3M3 10h5M3 15h7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M10 5h7M12 10h5M14 15h3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><path d="M3 18h3m2 0h1m2 0h3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';

/** Registers the legal-style list toolbar toggle. */
export default class MultiLevelListUI extends Plugin {
	static override readonly pluginName = 'MultiLevelListUI';
	static override readonly requires = [MultiLevelListEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('legalList');
		if (!ui || !command) return;

		ui.componentFactory.add('legalList', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label: 'Legal-style list',
				icon: LEGAL_ICON,
				tooltip: 'Legal-style list',
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('legalList');
			});
			return button;
		});
	}
}
