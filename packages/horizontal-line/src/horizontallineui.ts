// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import HorizontalLineEditing from './horizontallineediting.js';
import { HORIZONTAL_LINE_ICON_SVG } from './horizontallineicon.js';

/** Registers the `horizontalLine` toolbar button. */
export default class HorizontalLineUI extends Plugin {
	static override readonly pluginName = 'HorizontalLineUI';
	static override readonly requires = [HorizontalLineEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('horizontalLine');
		if (!command) return;

		ui.componentFactory.add('horizontalLine', locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Horizontal line');
			button.set({ label, icon: HORIZONTAL_LINE_ICON_SVG, tooltip: label });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('horizontalLine');
			});
			return button;
		});
	}
}
