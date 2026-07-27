// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { ToggleButtonView } from '@editor-clone/ui';
import CodeBlockEditing from './codeblockediting.js';
import CodeBlockDropdownView from './codeblockdropdownview.js';
import { readCodeBlockLanguages } from './codeblockconfig.js';
import { CODE_BLOCK_METADATA_COMMAND, DEFAULT_CODE_BLOCK_LANGUAGE } from './constants.js';
import type { CodeBlockMetadataCommandValue } from './codeblockmetadatacommand.js';

/** Registers the `codeBlock` toolbar language dropdown. */
export default class CodeBlockUI extends Plugin {
	static override readonly pluginName = 'CodeBlockUI';
	static override readonly requires = [CodeBlockEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('codeBlock');
		if (!command) return;

		ui.componentFactory.add('codeBlock', locale => {
			command.refresh();
			const dropdown = new CodeBlockDropdownView(locale, readCodeBlockLanguages(editor));
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown
				.bind('value')
				.to(command, 'value', value => (typeof value === 'string' ? value : DEFAULT_CODE_BLOCK_LANGUAGE));
			dropdown.on('execute', (_info, language) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('codeBlock', { language });
			});
			return dropdown;
		});

		const metadataCommand = editor.commands.get(CODE_BLOCK_METADATA_COMMAND);
		if (!metadataCommand) return;

		ui.componentFactory.add('codeBlockLineNumbers', locale => {
			const button = new ToggleButtonView(locale);
			const label = editor.t('Toggle code block line numbers');
			button.set({
				label,
				tooltip: label,
				isToggleable: true,
			});
			button.bind('isEnabled').to(metadataCommand, 'isEnabled');
			button.bind('isOn').to(metadataCommand, 'value', value => {
				const metadata = value as CodeBlockMetadataCommandValue | null | undefined;
				return metadata?.lineNumbers === true;
			});
			button.on('execute', () => {
				if (editor.editing.view.isComposing) return;
				const value = metadataCommand.value as CodeBlockMetadataCommandValue | null | undefined;
				editor.execute(CODE_BLOCK_METADATA_COMMAND, { lineNumbers: value?.lineNumbers !== true });
			});
			return button;
		});
	}
}
