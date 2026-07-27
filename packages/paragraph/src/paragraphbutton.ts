// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ToggleButtonView } from '@editor-clone/ui';
import { getEditorUI } from './editorwithui.js';
import { PARAGRAPH_ICON_SVG } from './paragraphicon.js';
import ParagraphEditing from './paragraphediting.js';

/**
 * Toolbar toggle that reflects whether the selection is inside a paragraph.
 */
export default class ParagraphButton extends Plugin {
	static override readonly pluginName = 'ParagraphButton';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('paragraph');
		if (!command) return;

		ui.componentFactory.add('paragraph', locale => {
			const button = new ToggleButtonView(locale);
			button.set({
				label: editor.t('Paragraph'),
				icon: PARAGRAPH_ICON_SVG,
				tooltip: editor.t('Paragraph'),
				isToggleable: true,
			});

			button.bind('isEnabled').to(command, 'isEnabled');
			button.bind('isOn').to(command, 'value', (value: unknown) => Boolean(value));

			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('paragraph');
			});

			return button;
		});
	}
}
