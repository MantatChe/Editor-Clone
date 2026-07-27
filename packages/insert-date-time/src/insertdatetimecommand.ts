// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '@editor-clone/typing';
import { readInsertDateTimeConfig } from './config.js';
import { formatDateTime, toValidDate, type DateTimeValue } from './formatdatetime.js';

export interface InsertDateTimeCommandExecuteOptions {
	readonly value?: DateTimeValue;
	readonly format?: string;
	readonly locale?: string;
	readonly timeZone?: string;
}

/** Inserts a localized date/time string at the current selection. */
export default class InsertDateTimeCommand extends Command {
	override execute(options: InsertDateTimeCommandExecuteOptions = {}): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const config = readInsertDateTimeConfig(editor);
		const date = options.value === undefined ? config.dateProvider() : toValidDate(options.value);
		if (!date || !Number.isFinite(date.getTime())) return null;

		const format =
			typeof options.format === 'string' && options.format.length > 0 ? options.format : config.defaultFormat;
		const text = formatDateTime(date, format, options.locale ?? config.locale, {
			timeZone: options.timeZone ?? config.timeZone,
		});

		editor.model.change(writer => {
			insertTextAtSelection(writer, editor.model.selection, text);
		});
		return text;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor || !readInsertDateTimeConfig(editor).enabled) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		return editor.model.schema.checkChild(position.parent, '$text');
	}
}
