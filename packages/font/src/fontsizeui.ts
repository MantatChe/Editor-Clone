// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import type { Locale } from '@editor-clone/utils';
import FontDropdownView from './fontdropdownview.js';
import FontSizeInputView, {
	normalizeFontSizeUnit,
	type FontSizeInputViewOptions,
} from './fontsizeinputview.js';
import { normalizeFontSize } from './fontutils.js';
import { readFontDropdownOptions } from './fontuiutils.js';
import FontSizeEditing from './fontsizeediting.js';

/** Registers the `fontSize` toolbar dropdown. */
export default class FontSizeUI extends Plugin {
	static override readonly pluginName = 'FontSizeUI';
	static override readonly requires = [FontSizeEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;
		const command = editor.commands.get('fontSize');
		if (!command) return;

		ui.componentFactory.add('fontSize', locale => {
			const dropdown = new FontDropdownView(
				locale,
				readFontDropdownOptions(editor, 'font.size.options', normalizeFontSize),
			);
			dropdown.set({ label: editor.t('Font size'), class: 'ck-font-size-dropdown' });
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.bind('value').to(command, 'value', value => (typeof value === 'string' ? value : ''));
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('fontSize', { value });
			});
			return dropdown;
		});

		const createInput = (locale?: Locale) => {
			const input = new FontSizeInputView(locale, readFontSizeInputOptions(editor));
			input.set({ label: editor.t('Font size'), class: 'ck-font-size-input' });
			input.bind('isEnabled').to(command, 'isEnabled');
			input.bind('value').to(command, 'value', value => (typeof value === 'string' ? value : ''));
			input.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				editor.execute('fontSize', { value });
			});
			return input;
		};
		ui.componentFactory.add('fontSizeInput', createInput);
		/** TinyMCE migration alias. */
		ui.componentFactory.add('fontsizeinput', createInput);
	}
}

function readFontSizeInputOptions(editor: FontSizeUI['editor']): FontSizeInputViewOptions {
	const input = editor.config.get('font.size.input');
	const record =
		input && typeof input === 'object' && !Array.isArray(input)
			? (input as Record<string, unknown>)
			: {};
	const defaultUnit =
		record.defaultUnit ??
		editor.config.get('font.size.defaultUnit') ??
		editor.config.get('font_size_input_default_unit');
	return {
		defaultUnit: normalizeFontSizeUnit(defaultUnit),
		commitOnBlur: record.commitOnBlur !== false,
	};
}
