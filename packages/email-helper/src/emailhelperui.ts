// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { ButtonView } from '@editor-clone/ui';
import { getEditorUI } from '@editor-clone/paragraph';
import { EMAIL_HELPER_COMMAND, EMAIL_HELPER_COMPONENT } from './constants.js';
import EmailHelperEditing from './emailhelperediting.js';

const EMAIL_HELPER_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M2.5 5.2A2.2 2.2 0 0 1 4.7 3h10.6a2.2 2.2 0 0 1 2.2 2.2v9.6a2.2 2.2 0 0 1-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2V5.2Zm2.2-.7a.7.7 0 0 0-.7.7v.4l6 3.8 6-3.8v-.4a.7.7 0 0 0-.7-.7H4.7Zm11.3 2.8-5.6 3.5a.8.8 0 0 1-.8 0L4 7.3v7.5c0 .4.3.7.7.7h10.6c.4 0 .7-.3.7-.7V7.3Z" fill="currentColor"/></svg>';

/** Registers the email-helper toolbar button. */
export default class EmailHelperUI extends Plugin {
	static override readonly pluginName = 'EmailHelperUI';
	static override readonly requires = [EmailHelperEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(EMAIL_HELPER_COMMAND);
		if (!ui || !command) return;

		const label = editor.t('Email helper');
		ui.componentFactory.add(EMAIL_HELPER_COMPONENT, locale => {
			const button = new ButtonView(locale);
			button.set({ label, icon: EMAIL_HELPER_ICON, tooltip: label, class: 'ck-email-helper-button' });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(EMAIL_HELPER_COMMAND);
			});
			return button;
		});
	}
}
