// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BOOKMARK_ID, BOOKMARK_MODEL } from './constants.js';
import { normalizeBookmarkId } from './bookmarkutils.js';

export interface BookmarkCommandExecuteOptions {
	readonly id?: string | null;
}

/** Inserts or renames an inline bookmark anchor at the current selection. */
export default class BookmarkCommand extends Command {
	override execute(options: BookmarkCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const id = normalizeBookmarkId(options.id);
		if (!id) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			const selected = selection.getSelectedElement();
			if (selected instanceof model.Element && selected.name === BOOKMARK_MODEL) {
				writer.setAttribute(BOOKMARK_ID, id, selected);
				writer.setSelection(writer.createPositionAfter(selected));
				return;
			}

			const selectedTextRuns = selection.isCollapsed ?
				[] :
				[...selection.getRanges()].flatMap(range =>
					[...range.getWalker()]
						.filter(step => step.type === 'text')
						.map(step => ({
							data: step.item.data,
							attributes: Object.fromEntries(step.item.getAttributes()),
						})),
				);

			if (!selection.isCollapsed) {
				for (const range of [...selection.getRanges()]) writer.remove(range);
			}

			const position = selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			if (!editor.model.schema.checkChild(position.parent, BOOKMARK_MODEL)) return;
			const bookmark = writer.createElement(BOOKMARK_MODEL, { [BOOKMARK_ID]: id });
			writer.insert(bookmark, position.parent, position.offset);
			let nextPosition = writer.createPositionAfter(bookmark);
			for (const run of selectedTextRuns) {
				const text = writer.insertText(run.data, run.attributes, nextPosition);
				nextPosition = writer.createPositionAfter(text);
			}
			writer.setSelection(nextPosition);
		});
	}

	protected _getValue(): string | null {
		const editor = this.editor;
		if (!editor) return null;
		const selected = editor.model.selection.getSelectedElement();
		const id =
			selected instanceof model.Element && selected.name === BOOKMARK_MODEL
				? selected.getAttribute(BOOKMARK_ID)
				: null;
		return typeof id === 'string' ? id : null;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		return editor.model.schema.checkChild(position.parent, BOOKMARK_MODEL);
	}
}
