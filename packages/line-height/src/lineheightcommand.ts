// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { DEFAULT_LINE_HEIGHT_VALUE, LINE_HEIGHT_ATTRIBUTE } from './constants.js';
import { normalizeLineHeightCommandValue, readLineHeightOptions } from './lineheightconfig.js';

export interface LineHeightCommandExecuteOptions {
	readonly value?: string | number;
}

/** Applies a lineHeight attribute to selected block elements. */
export default class LineHeightCommand extends Command {
	override execute(options: LineHeightCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const lineHeight = normalizeLineHeightCommandValue(
			options.value ?? this.value ?? DEFAULT_LINE_HEIGHT_VALUE,
			readLineHeightOptions(editor),
		);

		editor.model.change(writer => {
			const blocks = getSelectedLineHeightBlocks(editor.model, editor.model.selection);
			for (const block of blocks) {
				if (lineHeight === DEFAULT_LINE_HEIGHT_VALUE) writer.removeAttribute(LINE_HEIGHT_ATTRIBUTE, block);
				else writer.setAttribute(LINE_HEIGHT_ATTRIBUTE, lineHeight, block);
			}
			const last = blocks[blocks.length - 1];
			if (last) {
				const offset = Math.min(
					editor.model.selection.getLastPosition()?.offset ?? last.maxOffset,
					last.maxOffset,
				);
				writer.setSelection(writer.createPositionAt(last, offset));
			}
		});
		this.set('value', lineHeight);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedLineHeightBlocks(editor.model, editor.model.selection).length > 0;
	}

	protected _getValue(): string {
		const editor = this.editor;
		if (!editor) return DEFAULT_LINE_HEIGHT_VALUE;
		const block = getSelectedLineHeightBlocks(editor.model, editor.model.selection)[0];
		const value = block?.getAttribute(LINE_HEIGHT_ATTRIBUTE);
		return typeof value === 'string' ? value : DEFAULT_LINE_HEIGHT_VALUE;
	}
}

export function getSelectedLineHeightBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			const block = lineHeightBlockAtPosition(document.schema, range.start, false);
			if (block && !seen.has(block)) {
				seen.add(block);
				blocks.push(block);
			}
			continue;
		}

		const startBlock = lineHeightBlockAtPosition(document.schema, range.start, false);
		const endBlock = lineHeightBlockAtPosition(document.schema, range.end, true) ?? startBlock;
		if (!startBlock || !endBlock || startBlock.parent !== endBlock.parent) continue;
		const parent = startBlock.parent;
		if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) continue;
		const startIndex = parent.getChildIndex(startBlock);
		const endIndex = parent.getChildIndex(endBlock);
		if (startIndex === null || endIndex === null) continue;
		for (let i = Math.min(startIndex, endIndex); i <= Math.max(startIndex, endIndex); i++) {
			const child = parent.getChild(i);
			if (child instanceof model.Element && isLineHeightBlock(document.schema, child) && !seen.has(child)) {
				seen.add(child);
				blocks.push(child);
			}
		}
	}

	return blocks;
}

function lineHeightBlockAtPosition(
	schema: model.Schema,
	position: model.Position,
	preferPrevious: boolean,
): model.Element | null {
	let parent: model.Element | model.DocumentFragment | null;
	try {
		parent = position.parent;
	} catch {
		return null;
	}
	if (parent instanceof model.RootElement) {
		const adjacent = preferPrevious
			? (position.nodeBefore ?? position.nodeAfter)
			: (position.nodeAfter ?? position.nodeBefore);
		return adjacent instanceof model.Element && isLineHeightBlock(schema, adjacent) ? adjacent : null;
	}
	let block: model.Element | null = parent instanceof model.Element ? parent : null;
	while (block) {
		if (isLineHeightBlock(schema, block)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function isLineHeightBlock(schema: model.Schema, block: model.Element): boolean {
	return schema.isBlock(block) && schema.checkAttribute(block, LINE_HEIGHT_ATTRIBUTE);
}
