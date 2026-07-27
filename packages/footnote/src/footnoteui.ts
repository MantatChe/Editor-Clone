// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import FootnoteEditing from './footnoteediting.js';
import { INSERT_FOOTNOTE_COMMAND } from './constants.js';
import { FOOTNOTE_ICON_SVG } from './footnoteicon.js';

/** Registers the insert footnote toolbar button. */
export default class FootnoteUI extends Plugin {
	static override readonly pluginName = 'FootnoteUI';
	static override readonly requires = [FootnoteEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(INSERT_FOOTNOTE_COMMAND);
		if (!command) return;

		ui.componentFactory.add(INSERT_FOOTNOTE_COMMAND, locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Footnote');
			button.set({ label, icon: FOOTNOTE_ICON_SVG, tooltip: label });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(INSERT_FOOTNOTE_COMMAND);
			});
			return button;
		});
	}
}
