// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { PAGE_BREAK_MODEL } from './constants.js';

/** Inserts a pageBreak block object at the current block boundary. */
export default class PageBreakCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const root = editor.model.getRoot('main');
			if (!root) return;
			const selectionPosition = editor.model.selection.getFirstPosition();
			if (isInsideTable(selectionPosition)) return;
			const insertPosition = findInsertionPosition(editor.model, editor.model.selection, writer);
			if (!insertPosition || !editor.model.schema.checkChild(insertPosition.parent, PAGE_BREAK_MODEL)) return;

			const pageBreak = writer.createElement(PAGE_BREAK_MODEL);
			writer.insert(pageBreak, insertPosition.parent, insertPosition.offset);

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
		if (isInsideTable(position)) return false;
		const root = editor.model.getRoot('main');
		if (!root) return false;
		const parent = insertionParent(position) ?? root;
		return editor.model.schema.checkChild(parent, PAGE_BREAK_MODEL);
	}
}

function isInsideTable(position: model.Position | null): boolean {
	if (!position) return false;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return false;
	}
	while (current) {
		if (current instanceof model.Element && (current.name === 'tableCell' || current.name === 'table')) return true;
		current = current.parent ?? null;
	}
	return false;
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
