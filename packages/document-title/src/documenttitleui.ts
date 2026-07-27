// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { DOCUMENT_TITLE_COMMAND, DOCUMENT_TITLE_COMPONENT } from './constants.js';
import DocumentTitleEditing from './documenttitleediting.js';
import DocumentTitleInputView from './documenttitleinputview.js';

/** Registers the document-title toolbar input. */
export default class DocumentTitleUI extends Plugin {
	static override readonly pluginName = 'DocumentTitleUI';
	static override readonly requires = [DocumentTitleEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(DOCUMENT_TITLE_COMMAND);
		if (!command) return;

		ui.componentFactory.add(DOCUMENT_TITLE_COMPONENT, locale => {
			const input = new DocumentTitleInputView(locale);
			input.set({ label: editor.t('Document title') });
			input.bind('isEnabled').to(command, 'isEnabled');
			input.bind('value').to(command, 'value');
			input.on('execute', (_info, title) => {
				if (editor.editing.view.isComposing) return;
				editor.execute(DOCUMENT_TITLE_COMMAND, { title });
			});
			return input;
		});
	}
}
