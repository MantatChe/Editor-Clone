// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	DEFAULT_MAX_HEADING_LEVEL,
	MAX_HEADING_LEVEL_ATTRIBUTE,
	TABLE_OF_CONTENTS_COMMAND,
	TABLE_OF_CONTENTS_MODEL,
} from './constants.js';
import InsertTableOfContentsCommand from './tableofcontentscommand.js';
import {
	registerTableOfContentsDataDowncast,
	registerTableOfContentsEditingDowncast,
	registerTableOfContentsUpcast,
} from './tocconversion.js';
import { setupTableOfContentsClickHandling } from './tocclick.js';
import { refreshAllTableOfContentsWidgets } from './tocrefresh.js';

/** Registers table-of-contents schema, conversion, command, and reactive refresh. */
export default class TableOfContentsEditing extends Plugin {
	static override readonly pluginName = 'TableOfContentsEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			tableOfContents: { maxHeadingLevel: DEFAULT_MAX_HEADING_LEVEL, showEmptyHeadings: false },
		});

		editor.model.schema.register(TABLE_OF_CONTENTS_MODEL, {
			inheritAllFrom: '$blockObject',
			allowAttributes: MAX_HEADING_LEVEL_ATTRIBUTE,
		});

		registerTableOfContentsUpcast(editor);
		registerTableOfContentsDataDowncast(editor.conversion.dataDowncast, editor);
		registerTableOfContentsEditingDowncast(editor.conversion.editingDowncast, editor);
		editor.addCommand(TABLE_OF_CONTENTS_COMMAND, new InsertTableOfContentsCommand());
	}

	override afterInit(): void {
		setupTableOfContentsClickHandling(this.editor);
		this.editor.model.on('change:data', (_info, ...args) => {
			if (shouldRefreshTableOfContents(args[0] as model.ChangeDataPayload | undefined)) {
				refreshAllTableOfContentsWidgets(this.editor);
			}
		});
	}
}

function shouldRefreshTableOfContents(payload: model.ChangeDataPayload | undefined): boolean {
	if (!payload || payload.isDocumentReset) return true;
	return payload.changes.some(change => {
		if ('name' in change && change.name === TABLE_OF_CONTENTS_MODEL) return true;
		if ('name' in change && typeof change.name === 'string' && /^heading[1-6]$/.test(change.name)) return true;
		if ('key' in change && change.key === MAX_HEADING_LEVEL_ATTRIBUTE) return true;
		if ('name' in change && change.name === '$text') {
			const parent = 'position' in change ? change.position.parent : null;
			return parent instanceof model.Element && /^heading[1-6]$/.test(parent.name);
		}
		return false;
	});
}
