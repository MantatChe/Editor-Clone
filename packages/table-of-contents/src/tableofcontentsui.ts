// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import { TABLE_OF_CONTENTS_COMMAND } from './constants.js';
import TableOfContentsEditing from './tableofcontentsediting.js';

const TABLE_OF_CONTENTS_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><path d="M3 4h14v1.5H3V4zm0 4h10v1.5H3V8zm0 4h14v1.5H3v-1.5zm0 4h10V17H3v-1.5z" fill="currentColor"/></svg>';

/** Registers the insert table of contents toolbar button. */
export default class TableOfContentsUI extends Plugin {
	static override readonly pluginName = 'TableOfContentsUI';
	static override readonly requires = [TableOfContentsEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get(TABLE_OF_CONTENTS_COMMAND);
		if (!command) return;

		ui.componentFactory.add(TABLE_OF_CONTENTS_COMMAND, locale => {
			const button = new ButtonView(locale);
			const label = editor.t('Table of contents');
			button.set({ label, icon: TABLE_OF_CONTENTS_ICON, tooltip: label });
			button.bind('isEnabled').to(command, 'isEnabled');
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				editor.execute(TABLE_OF_CONTENTS_COMMAND);
			});
			return button;
		});
	}
}
