// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BLOCK_QUOTE_MODEL } from './constants.js';

/** Maximum nesting depth for block quotes. */
const MAX_NESTING = 5;

export interface BlockQuoteCommandExecuteOptions {
	/** Force wrapping even when the selection is already inside a quote. Useful for nested quotes. */
	readonly forceValue?: boolean;
}

/** Toggles blockQuote containers around selected text blocks. */
export default class BlockQuoteCommand extends Command {
	override execute(options: BlockQuoteCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			const activeQuote = findEnclosingBlockQuote(selection.getFirstPosition());
			const shouldWrap = options.forceValue === true || !activeQuote;
			const MAX_NESTING = 5;

			if (!shouldWrap && activeQuote) {
				const selectedBlocks = getSelectedQuoteBlocks(editor.model, selection).filter(
					block => block.parent === activeQuote,
				);
				if (selectedBlocks.length > 0 && selectedBlocks.length < activeQuote.childCount) {
					unwrapSelectedBlocksFromQuote(writer, activeQuote, selectedBlocks);
				} else {
					unwrapQuote(writer, activeQuote);
				}
				return;
			}

			if (countBlockQuoteNesting(selection.getFirstPosition()) >= MAX_NESTING) return;

			const blocks = getSelectedQuoteBlocks(editor.model, selection);
			if (blocks.length === 0) return;
			wrapBlocks(writer, blocks);
		});
		this.refresh();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return (
			getSelectedQuoteBlocks(editor.model, editor.model.selection).length > 0 ||
			!!findEnclosingBlockQuote(editor.model.selection.getFirstPosition())
		);
	}

	protected _getValue(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return !!findEnclosingBlockQuote(editor.model.selection.getFirstPosition());
	}
}

export function getSelectedQuoteBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	const schema = document.schema;

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			const block = blockAtPosition(schema, range.start, false);
			if (block && !seen.has(block)) {
				seen.add(block);
				blocks.push(block);
			}
			continue;
		}

		const startBlock = blockAtPosition(schema, range.start, false);
		const endBlock = blockAtPosition(schema, range.end, true) ?? startBlock;
		if (!startBlock || !endBlock || startBlock.parent !== endBlock.parent) continue;
		const parent = startBlock.parent;
		if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) continue;
		const startIndex = parent.getChildIndex(startBlock);
		const endIndex = parent.getChildIndex(endBlock);
		if (startIndex === null || endIndex === null) continue;
		for (let i = Math.min(startIndex, endIndex); i <= Math.max(startIndex, endIndex); i++) {
			const child = parent.getChild(i);
			if (child instanceof model.Element && schema.isBlock(child) && !seen.has(child)) {
				seen.add(child);
				blocks.push(child);
			}
		}
	}

	return blocks.filter(block => !!block.parent && document.schema.checkChild(block.parent, BLOCK_QUOTE_MODEL));
}

export function findEnclosingBlockQuote(position: model.Position | null | undefined): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && current.name === BLOCK_QUOTE_MODEL) return current;
		current = current.parent ?? null;
	}
	return null;
}

function blockAtPosition(
	schema: model.Schema,
	position: model.Position,
	preferPrevious: boolean,
): model.Element | null {
	let parent: model.Element | model.DocumentFragment;
	try {
		parent = position.parent;
	} catch {
		return null;
	}
	if (parent instanceof model.Element && schema.isBlock(parent)) {
		// A native triple-click selection commonly ends at offset 0 of the
		// following block. That boundary belongs to the preceding block for
		// block-level formatting; otherwise the following block is formatted
		// even though no content from it was selected.
		if (preferPrevious && position.offset === 0) {
			const previous = previousSiblingBlock(schema, parent);
			if (previous) return previous;
		}
		return parent;
	}
	const adjacent = preferPrevious
		? (position.nodeBefore ?? position.nodeAfter)
		: (position.nodeAfter ?? position.nodeBefore);
	if (adjacent instanceof model.Element && schema.isBlock(adjacent)) return adjacent;
	let current: model.Element | model.DocumentFragment | null = parent;
	while (current && !(current instanceof model.RootElement)) {
		if (current instanceof model.Element && schema.isBlock(current)) return current;
		current = current.parent ?? null;
	}
	return null;
}

function previousSiblingBlock(schema: model.Schema, block: model.Element): model.Element | null {
	const parent = block.parent;
	if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) return null;
	const index = parent.getChildIndex(block);
	if (index === null) return null;

	for (let i = index - 1; i >= 0; i--) {
		const sibling = parent.getChild(i);
		if (sibling instanceof model.Element && schema.isBlock(sibling)) return sibling;
	}

	return null;
}

export function wrapBlocks(writer: model.Writer, blocks: model.Element[]): model.Element | null {
	const first = blocks[0];
	if (!first?.parent) return null;
	const parent = first.parent;
	const quote = writer.createElement(BLOCK_QUOTE_MODEL);
	const firstOffset = first.startOffset ?? 0;
	writer.insert(quote, parent, firstOffset);

	let insertOffset = 0;
	let firstMoved: model.Element | null = null;
	let lastMoved: model.Element | null = null;
	for (const block of blocks) {
		if (!block.parent) continue;
		writer.move(writer.createRangeOn(block), writer.createPositionAt(quote, insertOffset));
		const moved =
			quote.getChild(insertOffset) instanceof model.Element
				? (quote.getChild(insertOffset) as model.Element)
				: null;
		firstMoved ??= moved;
		lastMoved = moved ?? lastMoved;
		insertOffset += 1;
	}
	if (firstMoved && lastMoved && firstMoved !== lastMoved) {
		writer.setSelection(
			writer.createRange(writer.createPositionAt(firstMoved, 0), writer.createPositionAt(lastMoved, 'end')),
		);
	} else {
		writer.setSelection(writer.createPositionAt(firstMoved ?? quote, 0));
	}
	return quote;
}

export function unwrapQuote(writer: model.Writer, quote: model.Element): void {
	const parent = quote.parent;
	if (!parent) return;
	let targetOffset = quote.startOffset ?? 0;
	let firstMoved: model.Element | null = null;
	while (quote.childCount > 0) {
		const child = quote.getChild(0);
		if (!child) break;
		writer.move(writer.createRangeOn(child), writer.createPositionAt(parent, targetOffset));
		if (!firstMoved && parent.getChildAtOffset(targetOffset) instanceof model.Element) {
			firstMoved = parent.getChildAtOffset(targetOffset) as model.Element;
		}
		targetOffset += 1;
	}
	writer.remove(quote);
	if (firstMoved) writer.setSelection(writer.createPositionAt(firstMoved, 0));
}

export function unwrapSelectedBlocksFromQuote(
	writer: model.Writer,
	quote: model.Element,
	blocks: readonly model.Element[],
): void {
	const parent = quote.parent;
	if (!parent) return;
	const indexes = blocks
		.map(block => (block.parent === quote ? quote.getChildIndex(block) : null))
		.filter((index): index is number => index !== null)
		.sort((a, b) => a - b);
	if (indexes.length === 0) return;

	const startIndex = indexes[0]!;
	const endIndex = indexes[indexes.length - 1]!;
	if (indexes.length === quote.childCount && startIndex === 0 && endIndex === quote.childCount - 1) {
		unwrapQuote(writer, quote);
		return;
	}

	const quoteOffset = quote.startOffset ?? 0;
	if (endIndex < quote.childCount - 1) {
		const afterQuote = writer.createElement(BLOCK_QUOTE_MODEL);
		writer.insert(afterQuote, parent, quoteOffset + 1);
		while (quote.childCount > endIndex + 1) {
			const child = quote.getChild(endIndex + 1);
			if (!child) break;
			writer.move(writer.createRangeOn(child), writer.createPositionAt(afterQuote, 'end'));
		}
	}

	let firstMoved: model.Element | null = null;
	let movedCount = 0;
	while (quote.childCount > startIndex && movedCount < indexes.length) {
		const child = quote.getChild(startIndex);
		if (!(child instanceof model.Element)) break;
		writer.move(writer.createRangeOn(child), writer.createPositionAt(parent, quoteOffset + 1 + movedCount));
		firstMoved ??= child;
		movedCount += 1;
	}

	if (quote.childCount === 0) writer.remove(quote);
	if (firstMoved?.parent) writer.setSelection(writer.createPositionAt(firstMoved, 0));
}

function countBlockQuoteNesting(position: model.Position | null): number {
	let depth = 0;
	let parent: model.Element | model.DocumentFragment | null = position?.parent ?? null;
	while (parent) {
		if (parent instanceof model.Element && parent.name === BLOCK_QUOTE_MODEL) depth++;
		parent = parent.parent ?? null;
	}
	return depth;
}
