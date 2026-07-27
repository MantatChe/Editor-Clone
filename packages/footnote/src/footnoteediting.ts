// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import InsertFootnoteCommand from './footnotecommand.js';
import { footnotePostFixer } from './footnotepostfixer.js';
import {
	registerFootnoteDowncast,
	registerFootnoteUpcast,
	refreshFootnoteReferenceLabels,
} from './footnoteconversion.js';
import {
	FOOTNOTE_ID_ATTRIBUTE,
	FOOTNOTE_ITEM_MODEL,
	FOOTNOTE_REFERENCE_MODEL,
	FOOTNOTE_SECTION_MODEL,
	INSERT_FOOTNOTE_COMMAND,
} from './constants.js';

/** Registers footnote schema, conversion, post-fixers, and the insert command. */
export default class FootnoteEditing extends Plugin {
	static override readonly pluginName = 'FootnoteEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;

		schema.register(FOOTNOTE_REFERENCE_MODEL, {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
			allowAttributes: FOOTNOTE_ID_ATTRIBUTE,
		});
		schema.extend('$block', { allowChildren: FOOTNOTE_REFERENCE_MODEL });

		schema.register(FOOTNOTE_SECTION_MODEL, {
			inheritAllFrom: '$block',
			allowIn: '$root',
			allowChildren: FOOTNOTE_ITEM_MODEL,
		});

		schema.register(FOOTNOTE_ITEM_MODEL, {
			inheritAllFrom: '$block',
			allowIn: FOOTNOTE_SECTION_MODEL,
			allowAttributes: FOOTNOTE_ID_ATTRIBUTE,
			allowChildren: ['paragraph'],
		});

		registerFootnoteUpcast(editor);
		registerFootnoteDowncast(editor.conversion.dataDowncast, editor, false);
		registerFootnoteDowncast(editor.conversion.editingDowncast, editor, true);
		editor.addCommand(INSERT_FOOTNOTE_COMMAND, new InsertFootnoteCommand());

		editor.model.registerPostFixer(writer => {
			const root = editor.model.getRoot('main');
			return root ? footnotePostFixer(writer, root) : false;
		});
	}

	override afterInit(): void {
		this.editor.model.on('change:data', (_info, ...args) => {
			if (shouldRefreshFootnoteLabels(args[0] as model.ChangeDataPayload | undefined)) {
				refreshFootnoteReferenceLabels(this.editor);
			}
		});
	}
}

function shouldRefreshFootnoteLabels(payload: model.ChangeDataPayload | undefined): boolean {
	if (!payload || payload.isDocumentReset) return true;
	return payload.changes.some(
		change =>
			('name' in change &&
				(change.name === FOOTNOTE_REFERENCE_MODEL ||
					change.name === FOOTNOTE_SECTION_MODEL ||
					change.name === FOOTNOTE_ITEM_MODEL)) ||
			('key' in change && change.key === FOOTNOTE_ID_ATTRIBUTE),
	);
}
