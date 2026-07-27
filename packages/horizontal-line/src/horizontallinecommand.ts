// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { HORIZONTAL_LINE_MODEL } from './constants.js';

/** Inserts a horizontalLine block object at the current block boundary. */
export default class HorizontalLineCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const root = editor.model.getRoot('main');
			if (!root) return;
			const blankParagraph = selectedBlankTopLevelParagraph(editor.model.selection);
			const insertPosition = blankParagraph?.parent
				? writer.createPositionAt(blankParagraph.parent, blankParagraph.startOffset ?? 0)
				: findInsertionPosition(editor.model, editor.model.selection, writer);
			if (!insertPosition || !editor.model.schema.checkChild(insertPosition.parent, HORIZONTAL_LINE_MODEL))
				return;
			if (blankParagraph?.parent) writer.remove(blankParagraph);

			const line = writer.createElement(HORIZONTAL_LINE_MODEL);
			writer.insert(line, insertPosition.parent, insertPosition.offset);

			const follow = writer.createElement('paragraph');
			writer.insert(follow, insertPosition.parent, insertPosition.offset + 1);
			writer.setSelection(writer.createPositionAt(follow, 0));
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position) return false;
		const root = editor.model.getRoot('main');
		if (!root) return false;
		const parent = insertionParent(position) ?? root;
		return editor.model.schema.checkChild(parent, HORIZONTAL_LINE_MODEL);
	}
}

function findInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer,
): model.Position | null {
	const first = selection.getFirstPosition();
	if (!first) return null;
	const parent = insertionParent(first);
	if (!parent) return writer.createPositionAt(document.getRoot('main')!, 'end');

	if (first.parent instanceof model.RootElement) {
		return writer.createPositionAt(parent, first.offset);
	}

	const block = nearestTopLevelBlock(first);
	if (!block?.parent) return writer.createPositionAt(parent, 'end');
	return writer.createPositionAfter(block);
}

function insertionParent(position: model.Position): model.Element | model.DocumentFragment | null {
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.RootElement) return current;
		// Future container features can opt into horizontalLine by allowing it directly.
		if (current instanceof model.Element && current.name !== 'paragraph') return current;
		current = current.parent ?? null;
	}
	return null;
}

function nearestTopLevelBlock(position: model.Position): model.Element | null {
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	let candidate: model.Element | null = current instanceof model.Element ? current : null;
	while (candidate?.parent && !(candidate.parent instanceof model.RootElement)) {
		candidate = candidate.parent instanceof model.Element ? candidate.parent : null;
	}
	return candidate;
}

function selectedBlankTopLevelParagraph(selection: model.Selection): model.Element | null {
	if (!selection.isCollapsed) return null;
	const position = selection.getFirstPosition();
	if (!position) return null;
	const block = nearestTopLevelBlock(position);
	if (!block || block.name !== 'paragraph' || !(block.parent instanceof model.RootElement)) return null;
	return isVisuallyBlankParagraph(block) ? block : null;
}

function isVisuallyBlankParagraph(paragraph: model.Element): boolean {
	if (paragraph.isEmpty) return false;
	for (const child of paragraph.getChildren()) {
		if (child instanceof model.Text) {
			if (child.data.replace(/\u00a0/g, ' ').trim().length > 0) return false;
			continue;
		}
		return false;
	}
	return true;
}
