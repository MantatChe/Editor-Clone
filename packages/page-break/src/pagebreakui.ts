// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import PageBreakEditing from './pagebreakediting.js';
import { PAGE_BREAK_COMMAND } from './constants.js';
import { PAGE_BREAK_ICON_SVG } from './pagebreakicon.js';

/** Registers the `pageBreak` toolbar button. */
export default class PageBreakUI extends Plugin {
	static override readonly pluginName = 'PageBreakUI';
	static override readonly requires = [PageBreakEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(PAGE_BREAK_COMMAND);
		if (!command) return;

		ui.componentFactory.add(PAGE_BREAK_COMMAND, locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Page break');
			button.set({ label, icon: PAGE_BREAK_ICON_SVG, tooltip: label });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(PAGE_BREAK_COMMAND);
			});
			return button;
		});
	}
}
