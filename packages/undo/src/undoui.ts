// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ButtonView } from '@editor-clone/ui';
import { REDO_ICON_SVG, UNDO_ICON_SVG } from './undoicons.js';
import UndoEditing from './undoediting.js';

/**
 * Registers `undo` and `redo` toolbar buttons.
 */
export default class UndoUI extends Plugin {
	static override readonly pluginName = 'UndoUI';
	static override readonly requires = [UndoEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const undoCommand = editor.commands.get('undo');
		const redoCommand = editor.commands.get('redo');
		if (!undoCommand || !redoCommand) return;

		ui.componentFactory.add('undo', locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Undo');
			button.set({
				label,
				icon: UNDO_ICON_SVG,
				tooltip: `${label} (${getEnvKeystroke('Ctrl+Z')})`,
				keystroke: 'Ctrl+Z',
			});
			button.bind('isEnabled').to(undoCommand, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('undo');
			});
			return button;
		});

		ui.componentFactory.add('redo', locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Redo');
			button.set({
				label,
				icon: REDO_ICON_SVG,
				tooltip: `${label} (${getEnvKeystroke('Ctrl+Shift+Z')})`,
				keystroke: 'Ctrl+Shift+Z',
			});
			button.bind('isEnabled').to(redoCommand, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute('redo');
			});
			return button;
		});
	}
}
