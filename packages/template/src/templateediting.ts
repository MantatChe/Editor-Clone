// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import InsertTemplateCommand from './templatecommand.js';

/**
 * Editing layer for the Template feature.
 *
 * Registers the `insertTemplate` command and exposes a convenience
 * `insertTemplate(html)` method for programmatic insertion.
 */
export default class TemplateEditing extends Plugin {
	static override readonly pluginName = 'TemplateEditing';

	override init(): void {
		const editor = this.editor;
		editor.config.define({ template: { templates: [] } });
		editor.addCommand('insertTemplate', new InsertTemplateCommand());
	}

	/**
	 * Programmatic helper: parse an HTML string through the data pipeline
	 * and insert the resulting model fragment at the current selection.
	 *
	 * This is independent of the configured template list and can be used
	 * by other plugins or external integrations.
	 */
	insertTemplate(html: string): void {
		const editor = this.editor;
		editor.data.insertHtml(html);
	}
}
