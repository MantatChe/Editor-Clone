// SPDX-License-Identifier: MIT

import { Command, Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { getSelectedWidgetElement, insertParagraphAroundWidget } from './modelutils.js';

export const INSERT_PARAGRAPH_BEFORE_WIDGET_COMMAND = 'insertParagraphBeforeWidget';
export const INSERT_PARAGRAPH_AFTER_WIDGET_COMMAND = 'insertParagraphAfterWidget';

class InsertParagraphAroundWidgetCommand extends Command {
	constructor(private readonly _where: 'before' | 'after') {
		super();
	}

	override execute(): model.Element | null {
		const editor = this.editor;
		if (!editor) return null;
		let inserted: model.Element | null = null;
		editor.model.change(writer => {
			const selected = getSelectedWidgetElement(editor.model.selection, editor.model.schema);
			if (!selected) return;
			inserted = insertParagraphAroundWidget(writer, editor.model.schema, selected, this._where);
		});
		return inserted;
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && getSelectedWidgetElement(this.editor.model.selection, this.editor.model.schema));
	}
}

/** Commands that create editable paragraphs around a selected block widget. */
export default class WidgetTypeAround extends Plugin {
	static override readonly pluginName = 'WidgetTypeAround';

	override init(): void {
		this.editor.addCommand(
			INSERT_PARAGRAPH_BEFORE_WIDGET_COMMAND,
			new InsertParagraphAroundWidgetCommand('before'),
		);
		this.editor.addCommand(INSERT_PARAGRAPH_AFTER_WIDGET_COMMAND, new InsertParagraphAroundWidgetCommand('after'));
	}
}
