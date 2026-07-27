// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	DETAILS_COLLAPSED_ATTRIBUTE,
	DETAILS_CONTENT_MODEL,
	DETAILS_MODEL,
	DETAILS_SUMMARY_MODEL,
} from './constants.js';

export interface InsertDetailsCommandExecuteOptions {
	/** Initial summary text. Defaults to `Summary`. */
	readonly summary?: string;
	/** Initial body paragraph text. Defaults to an empty paragraph. */
	readonly content?: string;
	/** Initial editing collapse state. Defaults to expanded. */
	readonly collapsed?: boolean;
	/** Wrap selected sibling blocks into the details body when possible. */
	readonly wrapSelection?: boolean;
}

/** Inserts a semantic details section with required summary and content children. */
export class InsertDetailsCommand extends Command {
	override execute(options: InsertDetailsCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			const selectedBlocks =
				options.wrapSelection === false ? [] : getSelectedSiblingBlocks(editor.model, selection);
			const insertion =
				selectedBlocks.length > 0
					? insertionBeforeSelectedBlocks(editor.model.schema, selectedBlocks, writer)
					: findDetailsInsertionPosition(editor.model, selection, writer);
			if (!insertion || !editor.model.schema.checkChild(insertion.parent, DETAILS_MODEL)) return;

			const details = writer.createElement(DETAILS_MODEL, {
				[DETAILS_COLLAPSED_ATTRIBUTE]: options.collapsed === true,
			});
			writer.insert(details, insertion.parent, insertion.offset);

			const summary = writer.createElement(DETAILS_SUMMARY_MODEL);
			writer.insert(summary, details, 0);
			writer.insertText(options.summary ?? 'Summary', {}, summary, 0);

			const content = writer.createElement(DETAILS_CONTENT_MODEL);
			writer.insert(content, details, 1);

			if (selectedBlocks.length > 0) {
				for (const block of selectedBlocks) {
					if (!block.parent) continue;
					writer.move(writer.createRangeOn(block), writer.createPositionAt(content, 'end'));
				}
			} else {
				const paragraph = writer.createElement('paragraph');
				writer.insert(paragraph, content, 0);
				if (options.content !== undefined) writer.insertText(options.content, {}, paragraph, 0);
			}

			writer.setSelection(writer.createPositionAt(summary, summary.maxOffset));
		});
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return !!findDetailsInsertionPosition(editor.model, editor.model.selection, null);
	}
}

/** Toggles the editing collapse state of the selected/enclosing details section. */
export class ToggleDetailsCollapseCommand extends Command {
	override execute(options: { collapsed?: boolean } = {}): void {
		const editor = this.editor;
		if (!editor) return;
		editor.model.change(writer => {
			const details = findSelectedOrEnclosingDetails(editor.model.selection);
			if (!details) return;
			const next = options.collapsed ?? details.getAttribute(DETAILS_COLLAPSED_ATTRIBUTE) !== true;
			writer.setAttribute(DETAILS_COLLAPSED_ATTRIBUTE, next, details);
		});
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return !!findSelectedOrEnclosingDetails(editor.model.selection);
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return (
			findSelectedOrEnclosingDetails(editor.model.selection)?.getAttribute(DETAILS_COLLAPSED_ATTRIBUTE) === true
		);
	}
}

export function findSelectedOrEnclosingDetails(selection: model.Selection): model.Element | null {
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && selected.name === DETAILS_MODEL) return selected;
	const range = selection.getFirstRange();
	if (range && range.start.parent === range.end.parent && range.start.parent instanceof model.RootElement) {
		const child = range.start.nodeAfter;
		if (
			child instanceof model.Element &&
			child.name === DETAILS_MODEL &&
			range.end.isEqual(range.start.getShiftedBy(child.offsetSize))
		) {
			return child;
		}
	}
	const position = selection.getFirstPosition();
	const enclosing = findEnclosingDetails(position);
	if (enclosing) return enclosing;
	const nodeAfter = position?.nodeAfter;
	if (nodeAfter instanceof model.Element && nodeAfter.name === DETAILS_MODEL) return nodeAfter;
	const nodeBefore = position?.nodeBefore;
	if (nodeBefore instanceof model.Element && nodeBefore.name === DETAILS_MODEL) return nodeBefore;
	return null;
}

export function findEnclosingDetails(position: model.Position | null | undefined): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && current.name === DETAILS_MODEL) return current;
		current = current.parent ?? null;
	}
	return null;
}

function findDetailsInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer | null,
): model.Position | null {
	const first = selection.getFirstPosition();
	const root = document.getRoot('main');
	if (!root) return null;
	if (!first)
		return writer ? writer.createPositionAt(root, 'end') : model.Position.fromParentAndOffset(root, root.maxOffset);

	let parent: model.Element | model.DocumentFragment;
	try {
		parent = first.parent;
	} catch {
		return null;
	}

	const parentAllowsDirectDetails =
		parent instanceof model.RootElement ||
		(parent instanceof model.Element && parent.name === DETAILS_CONTENT_MODEL);
	if (parentAllowsDirectDetails && document.schema.checkChild(parent, DETAILS_MODEL)) {
		return writer
			? writer.createPositionAt(parent, first.offset)
			: model.Position.fromParentAndOffset(parent, first.offset);
	}

	const block = nearestInsertionBlock(first, document.schema);
	if (block?.parent && document.schema.checkChild(block.parent, DETAILS_MODEL)) {
		return writer
			? writer.createPositionAfter(block)
			: model.Position.fromParentAndOffset(block.parent, (block.startOffset ?? 0) + block.offsetSize);
	}

	return document.schema.checkChild(root, DETAILS_MODEL)
		? writer
			? writer.createPositionAt(root, 'end')
			: model.Position.fromParentAndOffset(root, root.maxOffset)
		: null;
}

function insertionBeforeSelectedBlocks(
	schema: model.Schema,
	blocks: readonly model.Element[],
	writer: model.Writer,
): model.Position | null {
	const first = blocks[0];
	if (!first?.parent || !schema.checkChild(first.parent, DETAILS_MODEL)) return null;
	return writer.createPositionBefore(first);
}

function getSelectedSiblingBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	if (selection.isCollapsed) return [];
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	for (const range of selection.getRanges()) {
		if (range.start.parent === range.end.parent && document.schema.checkChild(range.start.parent, DETAILS_MODEL)) {
			for (const child of range.start.parent.getChildren()) {
				if (!(child instanceof model.Element) || !document.schema.isBlock(child) || seen.has(child)) continue;
				const start = child.startOffset ?? 0;
				const end = child.endOffset ?? start + child.offsetSize;
				if (start >= range.start.offset && end <= range.end.offset) {
					seen.add(child);
					blocks.push(child);
				}
			}
			continue;
		}

		const startBlock = nearestInsertionBlock(range.start, document.schema);
		const endBlock = nearestInsertionBlock(range.end, document.schema) ?? startBlock;
		if (!startBlock || !endBlock || startBlock.parent !== endBlock.parent) continue;
		const parent = startBlock.parent;
		if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) continue;
		if (!document.schema.checkChild(parent, DETAILS_MODEL)) continue;
		const startIndex = parent.getChildIndex(startBlock);
		const endIndex = parent.getChildIndex(endBlock);
		if (startIndex === null || endIndex === null) continue;
		for (let i = Math.min(startIndex, endIndex); i <= Math.max(startIndex, endIndex); i++) {
			const child = parent.getChild(i);
			if (child instanceof model.Element && document.schema.isBlock(child) && !seen.has(child)) {
				seen.add(child);
				blocks.push(child);
			}
		}
	}
	return blocks;
}

function nearestInsertionBlock(position: model.Position, schema: model.Schema): model.Element | null {
	let current: model.Element | model.DocumentFragment;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	if (current instanceof model.Element && schema.isBlock(current)) return current;

	let node: model.Element | model.DocumentFragment | null = current;
	while (node) {
		if (node instanceof model.Element && schema.isBlock(node)) return node;
		if (node instanceof model.Element && (node.name === DETAILS_CONTENT_MODEL || node.name === DETAILS_MODEL))
			return null;
		node = node.parent ?? null;
	}
	return null;
}

/** Repairs a malformed details subtree after structural editing/paste. */
export function fixDetailsStructure(writer: model.Writer, details: model.Element): boolean {
	const first = details.getChild(0);
	if (!(first instanceof model.Element) || first.name !== DETAILS_SUMMARY_MODEL) {
		const summary = writer.createElement(DETAILS_SUMMARY_MODEL);
		writer.insert(summary, details, 0);
		writer.insertText('Summary', {}, summary, 0);
		return true;
	}

	const second = details.getChild(1);
	if (!(second instanceof model.Element) || second.name !== DETAILS_CONTENT_MODEL) {
		const content = writer.createElement(DETAILS_CONTENT_MODEL);
		writer.insert(content, details, 1);
		return true;
	}

	if (details.childCount > 2) {
		const stray = details.getChild(2);
		if (stray) {
			writer.move(writer.createRangeOn(stray), writer.createPositionAt(second, 'end'));
			return true;
		}
	}

	if (second.isEmpty) {
		const paragraph = writer.createElement('paragraph');
		writer.insert(paragraph, second, 0);
		return true;
	}

	return clampSelectionFromDetailsShell(writer, details, first, second);
}

function clampSelectionFromDetailsShell(
	writer: model.Writer,
	details: model.Element,
	summary: model.Element,
	content: model.Element,
): boolean {
	const position = writer.model.selection.getFirstPosition();
	if (!position) return false;
	let parent: model.Element | model.DocumentFragment;
	try {
		parent = position.parent;
	} catch {
		return false;
	}
	if (parent !== details) return false;
	if (position.offset <= 1) {
		writer.setSelection(writer.createPositionAt(summary, Math.min(summary.maxOffset, 0)));
		return true;
	}
	const firstContentChild = content.getChild(0);
	if (firstContentChild instanceof model.Element) {
		writer.setSelection(writer.createPositionAt(firstContentChild, 0));
		return true;
	}
	writer.setSelection(writer.createPositionAt(content, 0));
	return true;
}
