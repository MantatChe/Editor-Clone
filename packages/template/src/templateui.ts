// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { DropdownView } from '@editor-clone/ui';
import type { ListItemDefinition } from '@editor-clone/ui';
import { getEditorUI } from '@editor-clone/paragraph';
import TemplateEditing from './templateediting.js';
import { readTemplateConfig, type TemplateDefinition } from './templateconfig.js';

/** Maximum number of templates before grouping is activated. */
const GROUP_THRESHOLD = 10;

/** Number of items per group when grouping is active. */
const GROUP_SIZE = 5;

/**
 * UI layer for the Template feature.
 *
 * Adds a `template` toolbar dropdown that lists the configured templates.
 * Clicking an item executes the `insertTemplate` command with the
 * corresponding template index.
 *
 * When more than {@link GROUP_THRESHOLD} templates are configured, items
 * are visually grouped with separator labels.
 */
export default class TemplateUI extends Plugin {
	static override readonly pluginName = 'TemplateUI';
	static override readonly requires = [TemplateEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		if (!ui) return;

		const command = editor.commands.get('insertTemplate');
		if (!command) return;

		ui.componentFactory.add('template', locale => {
			const templates = readTemplateConfig(editor);
			const items = buildListItems(templates);

			const dropdown = new DropdownView(locale, items);
			dropdown.buttonView.set({ label: 'Template', tooltip: true, withText: true });
			dropdown.bind('isEnabled').to(command, 'isEnabled');

			dropdown.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const index = typeof value === 'number' ? value : Number(value);
				if (!Number.isFinite(index)) return;
				editor.execute('insertTemplate', { templateIndex: index });
			});

			return dropdown;
		});
	}
}

/**
 * Build the list item definitions for the dropdown.
 *
 * Each template maps to a list item whose `value` is its index in the
 * config array.  When the total count exceeds {@link GROUP_THRESHOLD},
 * items are chunked into groups of {@link GROUP_SIZE} and a disabled
 * separator label is prepended to each group.
 */
function buildListItems(templates: readonly TemplateDefinition[]): ListItemDefinition[] {
	const items: ListItemDefinition[] = [];

	if (templates.length <= GROUP_THRESHOLD) {
		for (let i = 0; i < templates.length; i++) {
			const tmpl = templates[i]!;
			items.push({
				label: formatLabel(tmpl),
				value: i,
			});
		}
		return items;
	}

	let groupIndex = 0;
	for (let i = 0; i < templates.length; i += GROUP_SIZE) {
		groupIndex++;
		const end = Math.min(i + GROUP_SIZE, templates.length);
		items.push({
			label: `--- Group ${groupIndex} ---`,
			isEnabled: false,
		});
		for (let j = i; j < end; j++) {
			const tmpl = templates[j]!;
			items.push({
				label: formatLabel(tmpl),
				value: j,
			});
		}
	}

	return items;
}

function formatLabel(template: TemplateDefinition): string {
	if (template.description) {
		return `${template.title} - ${template.description}`;
	}
	return template.title;
}
