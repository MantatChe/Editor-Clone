// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { getSourceEditingLabel, getSourceEditingWithText } from './config.js';
import { SOURCE_EDITING_COMMAND } from './constants.js';
import SourceEditingEditing from './sourceeditingediting.js';

const SOURCE_EDITING_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M4 5.5h12v1.5H4V5.5zm0 4h12v1.5H4V9.5zm0 4h8v1.5H4V13.5z" fill="currentColor"/></svg>';

/** Registers the source editing toolbar toggle. */
export default class SourceEditingUI extends Plugin {
	static override readonly pluginName = 'SourceEditingUI';
	static override readonly requires = [SourceEditingEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(SOURCE_EDITING_COMMAND);
		if (!ui || !command) return;

		const sourceEditingConfig = editor.config.get('sourceEditing');
		const label = editor.t(getSourceEditingLabel(sourceEditingConfig));
		const withText = getSourceEditingWithText(sourceEditingConfig);
		ui.componentFactory.add(SOURCE_EDITING_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: SOURCE_EDITING_ICON,
				tooltip: label,
				isToggleable: true,
				withText,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(SOURCE_EDITING_COMMAND);
			});
			return button;
		});
	}
}
