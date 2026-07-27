// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';

type Element = model.Element;
type Position = model.Position;

/**
 * Inserts a new `paragraph` block at or after the current selection.
 */
export default class ParagraphCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			let position = selection.getFirstPosition();
			if (!position) return;

			// If inside a paragraph, place the new block after it.
			const block = findAncestorParagraph(position);
			if (block) {
				position = writer.createPositionAfter(block);
			}

			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, position);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor?.model.getRoot('main'));
	}

	protected _getValue(): boolean {
		const position = this.editor?.model.selection.getFirstPosition();
		if (!position) return false;
		return findAncestorParagraph(position) !== null;
	}
}

/**
 * Walk ancestors from a model position to find an enclosing `paragraph`.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-p-element
 */
export function findAncestorParagraph(position: Position): Element | null {
	let parent: model.Node | model.DocumentFragment | null;
	try {
		parent = position.parent;
	} catch {
		return null;
	}
	while (parent) {
		if (parent instanceof model.Element && parent.name === 'paragraph') {
			return parent;
		}
		if (parent instanceof model.RootElement) {
			const adjacent = position.nodeAfter ?? position.nodeBefore;
			if (adjacent instanceof model.Element && adjacent.name === 'paragraph') {
				return adjacent;
			}
			break;
		}
		parent = parent.parent ?? null;
	}
	return null;
}
