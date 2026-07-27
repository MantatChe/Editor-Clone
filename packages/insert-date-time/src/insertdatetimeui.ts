// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import { DropdownView, type ListItemDefinition } from '@editor-clone/ui';
import { INSERT_DATE_TIME_COMMAND } from './constants.js';
import { readInsertDateTimeConfig, type ResolvedInsertDateTimeConfig } from './config.js';
import { formatDateTime } from './formatdatetime.js';
import InsertDateTimeEditing from './insertdatetimeediting.js';

/** Registers the configurable date/time toolbar dropdown. */
export default class InsertDateTimeUI extends Plugin {
	static override readonly pluginName = 'InsertDateTimeUI';
	static override readonly requires = [InsertDateTimeEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get(INSERT_DATE_TIME_COMMAND);
		const config = readInsertDateTimeConfig(editor);
		if (!ui || !command || !config.enabled) return;

		ui.componentFactory.add(INSERT_DATE_TIME_COMMAND, locale => {
			const dropdown = new DropdownView(locale, createItems(config));
			dropdown.buttonView.set({
				label: editor.t(config.buttonLabel),
				tooltip: true,
				withText: true,
			});
			dropdown.bind('isEnabled').to(command, 'isEnabled');
			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing || !command.isEnabled || typeof value !== 'string') return;
				editor.execute(INSERT_DATE_TIME_COMMAND, { format: value });
			});
			return dropdown;
		});
	}
}

function createItems(config: ResolvedInsertDateTimeConfig): readonly ListItemDefinition[] {
	const now = config.dateProvider();
	return config.formats.map(item => {
		const preview = Number.isFinite(now.getTime())
			? formatDateTime(now, item.format, config.locale, { timeZone: config.timeZone })
			: item.format;
		return {
			label: item.label === item.format ? preview : `${item.label} — ${preview}`,
			value: item.format,
		};
	});
}
