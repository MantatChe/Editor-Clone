// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ToggleButtonView } from '@editor-clone/ui';
import { TODO_LIST_COMMAND } from './constants.js';
import TodoListEditing from './todolistediting.js';

const TODO_LIST_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect x="3" y="4" width="4" height="4" rx=".8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 6l1 1 2-3" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 6h7M3 12.5h4M10 12.5h7M3 16h4M10 16h7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

/** Registers the to-do list toolbar button. */
export default class TodoListUI extends Plugin {
	static override readonly pluginName = 'TodoListUI';
	static override readonly requires = [TodoListEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(TODO_LIST_COMMAND);
		if (!ui || !command) return;

		const label = editor.t('To-do list');
		const keystrokeLabel = getEnvKeystroke('Ctrl+Enter');
		ui.componentFactory.add(TODO_LIST_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: TODO_LIST_ICON,
				tooltip: `${label} (${keystrokeLabel} toggles checked item)`,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(TODO_LIST_COMMAND);
			});
			return button;
		});
	}
}
