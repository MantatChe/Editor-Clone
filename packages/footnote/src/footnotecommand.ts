// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { FOOTNOTE_ID_ATTRIBUTE, FOOTNOTE_REFERENCE_MODEL } from './constants.js';
import { createFootnoteId, ensureFootnoteSection, insertFootnoteItem } from './footnoteutils.js';

/** Inserts an inline footnote reference and a matching end-of-document entry. */
export default class InsertFootnoteCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const root = editor.model.getRoot('main');
			if (!root) return;
			const selection = editor.model.selection;
			if (!selection.isCollapsed) {
				for (const range of [...selection.getRanges()]) writer.remove(range);
			}

			const position = selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			if (!editor.model.schema.checkChild(position.parent, FOOTNOTE_REFERENCE_MODEL)) return;

			const footnoteId = createFootnoteId(root);
			const reference = writer.createElement(FOOTNOTE_REFERENCE_MODEL, {
				[FOOTNOTE_ID_ATTRIBUTE]: footnoteId,
			});
			writer.insert(reference, position.parent, position.offset);

			const section = ensureFootnoteSection(writer, root);
			insertFootnoteItem(writer, section, footnoteId);

			writer.setSelection(writer.createPositionAfter(reference));
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		return editor.model.schema.checkChild(position.parent, FOOTNOTE_REFERENCE_MODEL);
	}
}
