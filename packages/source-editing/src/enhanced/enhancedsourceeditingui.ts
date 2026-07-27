// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import { ENHANCED_SOURCE_EDITING_COMMAND } from './constants.js';
import EnhancedSourceEditingEditing from './enhancedsourceeditingediting.js';

const ENHANCED_SOURCE_EDITING_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M5 4h10v2H5V4zm0 5h10v2H5V9zm0 5h6v2H5v-2z" fill="currentColor"/><path d="M3 3h14v14H3V3zm1 1v12h12V4H4z" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';

/** Registers the enhanced source editing toolbar toggle. */
export default class EnhancedSourceEditingUI extends Plugin {
	static override readonly pluginName = 'EnhancedSourceEditingUI';
	static override readonly requires = [EnhancedSourceEditingEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(ENHANCED_SOURCE_EDITING_COMMAND);
		if (!ui || !command) return;

		const label = editor.t('Enhanced source editing');
		ui.componentFactory.add(ENHANCED_SOURCE_EDITING_COMMAND, locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label,
				icon: ENHANCED_SOURCE_EDITING_ICON,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', value => Boolean(value));
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(ENHANCED_SOURCE_EDITING_COMMAND);
			});
			return button;
		});
	}
}
