// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BLOCK_DIRECTION_ATTRIBUTE } from './constants.js';

export type BlockDirection = 'ltr' | 'rtl';

export interface BlockDirectionCommandExecuteOptions {
	readonly value?: BlockDirection | '' | null | string;
}

/** Applies an HTML writing direction to the selected block or list container. */
export default class BlockDirectionCommand extends Command {
	override execute(options: BlockDirectionCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const value = normalizeBlockDirection(options.value);
		const blocks = getSelectedDirectionalBlocks(editor.model, editor.model.selection);
		if (blocks.length === 0) return;

		editor.model.change(writer => {
			const targets = expandListDirectionTargets(blocks);
			for (const target of targets) {
				if (value) writer.setAttribute(BLOCK_DIRECTION_ATTRIBUTE, value, target);
				else writer.removeAttribute(BLOCK_DIRECTION_ATTRIBUTE, target);
			}
		});
		this.set('value', value);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedDirectionalBlocks(editor.model, editor.model.selection).length > 0;
	}

	protected _getValue(): BlockDirection | null {
		const editor = this.editor;
		if (!editor) return null;
		const first = getSelectedDirectionalBlocks(editor.model, editor.model.selection)[0];
		if (!first) return null;
		const list = parentList(first);
		return normalizeBlockDirection(list?.getAttribute(BLOCK_DIRECTION_ATTRIBUTE) ?? first.getAttribute(BLOCK_DIRECTION_ATTRIBUTE));
	}
}

export function normalizeBlockDirection(value: unknown): BlockDirection | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim().toLowerCase();
	return normalized === 'ltr' || normalized === 'rtl' ? normalized : null;
}

function expandListDirectionTargets(blocks: readonly model.Element[]): model.Element[] {
	const targets = new Set<model.Element>();
	for (const block of blocks) {
		const list = parentList(block);
		if (!list) {
			targets.add(block);
			continue;
		}
		targets.add(list);
		for (const child of list.getChildren()) {
			if (child instanceof model.Element && child.name === 'listItem') targets.add(child);
		}
	}
	return [...targets];
}

function parentList(block: model.Element): model.Element | null {
	const parent = block.parent;
	return parent instanceof model.Element && parent.name === 'list' ? parent : null;
}

function getSelectedDirectionalBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	const push = (block: model.Element | null): void => {
		if (!block || seen.has(block)) return;
		if (!document.schema.isBlock(block) || !document.schema.checkAttribute(block, BLOCK_DIRECTION_ATTRIBUTE)) return;
		seen.add(block);
		blocks.push(block);
	};

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			push(directionalBlockAtPosition(document.schema, range.start, false));
			continue;
		}
		push(directionalBlockAtPosition(document.schema, range.start, false));
		for (const step of range.getWalker()) {
			if (step.type === 'elementStart') push(step.item);
		}
		push(directionalBlockAtPosition(document.schema, range.end, true));
	}
	return blocks;
}

function directionalBlockAtPosition(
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
		return adjacent instanceof model.Element && isDirectionalBlock(schema, adjacent) ? adjacent : null;
	}
	let block = parent instanceof model.Element ? parent : null;
	if (preferPrevious && block && position.offset === 0 && isDirectionalBlock(schema, block)) {
		const blockParent = block.parent;
		const blockIndex = blockParent?.getChildIndex(block) ?? null;
		const previous =
			blockParent && blockIndex !== null && blockIndex > 0 ? blockParent.getChild(blockIndex - 1) : null;
		if (previous instanceof model.Element && isDirectionalBlock(schema, previous)) return previous;
	}
	while (block) {
		if (isDirectionalBlock(schema, block)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function isDirectionalBlock(schema: model.Schema, block: model.Element): boolean {
	return schema.isBlock(block) && schema.checkAttribute(block, BLOCK_DIRECTION_ATTRIBUTE);
}
