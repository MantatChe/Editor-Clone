// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { HARD_BREAK_MODEL } from './constants.js';
import { findAncestorByName } from './modelutils.js';

/** Inserts a `hardBreak` inline object at the current selection. */
export default class InsertHardBreakCommand extends Command {
	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			insertHardBreakAtSelection(writer, editor.model.selection, editor.model.schema);
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		if (findAncestorByName(position, 'codeBlock')) return false;
		return editor.model.schema.checkChild(position.parent, HARD_BREAK_MODEL);
	}
}

export function insertHardBreakAtSelection(
	writer: model.Writer,
	selection: model.Selection,
	schema: model.Schema,
): boolean {
	const firstPosition = selection.getFirstPosition();
	if (!firstPosition) return false;
	const typingAttributes = collectTypingAttributes(selection, firstPosition);

	if (
		selection.isCollapsed &&
		insertParagraphAfterTerminalHeading(writer, firstPosition, schema, typingAttributes)
	) {
		return true;
	}

	if (!selection.isCollapsed) {
		for (const range of [...selection.getRanges()]) writer.remove(range);
	}

	let position = firstPosition;
	try {
		// Re-resolve the path after selection deletion. The stored Position remains
		// the desired insertion anchor when deleting text/object ranges, but may now
		// point past the parent's current maxOffset.
		const parent = position.parent;
		if (position.offset > parent.maxOffset) position = writer.createPositionAt(parent, parent.maxOffset);
	} catch {
		return false;
	}

	if (!(position.parent instanceof model.Element)) return false;
	if (findAncestorByName(position, 'codeBlock')) return false;
	if (!schema.checkChild(position.parent, HARD_BREAK_MODEL)) return false;

	return insertHardBreakAtPosition(writer, position, typingAttributes);
}

function insertParagraphAfterTerminalHeading(
	writer: model.Writer,
	position: model.Position,
	schema: model.Schema,
	typingAttributes: ReadonlyMap<string, unknown>,
): boolean {
	const block = position.parent;
	if (!(block instanceof model.Element)) return false;
	if (!/^heading[1-6]$/.test(block.name)) return false;
	if (position.offset !== block.maxOffset) return false;

	const parent = block.parent;
	if (!parent || !schema.checkChild(parent, 'paragraph')) return false;

	const paragraph = writer.createElement('paragraph');
	writer.insert(paragraph, writer.createPositionAfter(block));
	writer.setSelection(writer.createPositionAt(paragraph, 0));
	applyTypingAttributes(writer, typingAttributes);
	return true;
}

function insertHardBreakAtPosition(
	writer: model.Writer,
	position: model.Position,
	typingAttributes: ReadonlyMap<string, unknown>,
): boolean {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return false;

	const hardBreak = writer.createElement(HARD_BREAK_MODEL);
	const textNode = position.textNode;
	if (textNode instanceof model.Text) {
		const textStart = textNode.startOffset ?? 0;
		const splitOffset = position.offset - textStart;
		const attrs = Object.fromEntries(textNode.getAttributes());
		const before = textNode.data.slice(0, splitOffset);
		const after = textNode.data.slice(splitOffset);

		writer.remove(textNode);
		let offset = textStart;
		if (before.length > 0) {
			writer.insertText(before, attrs, parent, offset);
			offset += before.length;
		}
		writer.insert(hardBreak, parent, offset);
		offset += hardBreak.offsetSize;
		if (after.length > 0) writer.insertText(after, attrs, parent, offset);
		writer.setSelection(writer.createPositionAfter(hardBreak));
		applyTypingAttributes(writer, typingAttributes);
		return true;
	}

	writer.insert(hardBreak, parent, position.offset);
	writer.setSelection(writer.createPositionAfter(hardBreak));
	applyTypingAttributes(writer, typingAttributes);
	return true;
}

function collectTypingAttributes(
	selection: model.Selection,
	position: model.Position,
): ReadonlyMap<string, unknown> {
	const selectionAttributes = new Map(selection.getAttributes());
	if (selectionAttributes.size > 0) return selectionAttributes;

	if (position.textNode instanceof model.Text) {
		return new Map(position.textNode.getAttributes());
	}

	const adjacentTextNode = position.nodeBefore ?? position.nodeAfter;
	if (!(adjacentTextNode instanceof model.Text)) return new Map();
	return filterBoundaryTypingAttributes(adjacentTextNode.getAttributes());
}

function applyTypingAttributes(writer: model.Writer, attributes: ReadonlyMap<string, unknown>): void {
	for (const [key, value] of attributes) {
		writer.setSelectionAttribute(key, value);
	}
}

function filterBoundaryTypingAttributes(attributes: Iterable<[string, unknown]>): ReadonlyMap<string, unknown> {
	const filtered = new Map<string, unknown>();
	for (const [key, value] of attributes) {
		if (isBoundaryLinkAttribute(key)) continue;
		filtered.set(key, value);
	}
	return filtered;
}

function isBoundaryLinkAttribute(key: string): boolean {
	return (
		key === 'linkHref' ||
		key === 'linkHtmlAttributes' ||
		key === 'linkTarget' ||
		key.startsWith('linkDecorator:')
	);
}
