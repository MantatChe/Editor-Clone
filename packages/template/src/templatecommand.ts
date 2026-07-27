// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type { TemplateDefinition } from './templateconfig.js';
import { readTemplateConfig } from './templateconfig.js';

export interface InsertTemplateCommandOptions {
	/** Index into the configured templates array. */
	readonly templateIndex?: number;
	/** Match a template by its exact title string. */
	readonly templateId?: string;
}

/**
 * Inserts a predefined content template at the current selection.
 *
 * Accepts either `{ templateIndex }` or `{ templateId }` (title match).
 * The resolved template's HTML `data` is inserted via the data controller's
 * `insertHtml()` pipeline (parse -> upcast -> model insertion).
 */
export default class InsertTemplateCommand extends Command {
	override execute(options: InsertTemplateCommandOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		const templates = readTemplateConfig(editor);
		const template = resolveTemplate(templates, options);
		if (!template) return;

		editor.data.insertHtml(template.data);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const templates = readTemplateConfig(editor);
		return templates.length > 0;
	}
}

function resolveTemplate(
	templates: readonly TemplateDefinition[],
	options: InsertTemplateCommandOptions,
): TemplateDefinition | null {
	if (typeof options.templateIndex === 'number') {
		const index = options.templateIndex;
		if (index >= 0 && index < templates.length) {
			return templates[index] ?? null;
		}
		return null;
	}

	if (typeof options.templateId === 'string') {
		return templates.find(t => t.title === options.templateId) ?? null;
	}

	return null;
}
