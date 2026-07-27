// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { DEFAULT_MAX_HEADING_LEVEL, MAX_HEADING_LEVEL_ATTRIBUTE, TABLE_OF_CONTENTS_MODEL } from './constants.js';

/** Inserts a tableOfContents block object at the current block boundary. */
export default class InsertTableOfContentsCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		const maxHeadingLevel = readConfiguredMaxLevel(editor);

		editor.model.change(writer => {
			const root = editor.model.getRoot('main');
			if (!root) return;
			const insertPosition = findInsertionPosition(editor.model, editor.model.selection, writer);
			if (!insertPosition || !editor.model.schema.checkChild(insertPosition.parent, TABLE_OF_CONTENTS_MODEL)) {
				return;
			}

			const toc = writer.createElement(TABLE_OF_CONTENTS_MODEL, {
				[MAX_HEADING_LEVEL_ATTRIBUTE]: maxHeadingLevel,
			});
			writer.insert(toc, insertPosition.parent, insertPosition.offset);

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
		const context = findInsertionContext(editor.model, position);
		return Boolean(context && editor.model.schema.checkChild(context.parent, TABLE_OF_CONTENTS_MODEL));
	}
}

function readConfiguredMaxLevel(editor: import('@editor-clone/core').Editor): number {
	const raw = editor.config.get('tableOfContents.maxHeadingLevel');
	const level = typeof raw === 'number' ? raw : DEFAULT_MAX_HEADING_LEVEL;
	return Math.min(6, Math.max(1, Math.trunc(level)));
}

function findInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer,
): model.Position | null {
	const first = selection.getFirstPosition();
	if (!first) return null;
	const context = findInsertionContext(document, first);
	if (!context) return writer.createPositionAt(document.getRoot('main')!, 'end');
	return writer.createPositionAt(context.parent, context.offset);
}

function findInsertionContext(
	document: model.Document,
	position: model.Position,
): { parent: model.Element | model.DocumentFragment; offset: number } | null {
	const root = document.getRoot('main');
	try {
		if (position.parent instanceof model.RootElement) {
			return { parent: position.parent, offset: position.offset };
		}
	} catch {
		return null;
	}
	let child = position.parent instanceof model.Element ? position.parent : null;
	let parent = child?.parent ?? null;
	while (child && parent) {
		if (document.schema.checkChild(parent, TABLE_OF_CONTENTS_MODEL)) {
			return { parent, offset: (child.startOffset ?? parent.maxOffset) + child.offsetSize };
		}
		child = parent instanceof model.Element ? parent : null;
		parent = child?.parent ?? null;
	}
	return root ? { parent: root, offset: root.maxOffset } : null;
}
