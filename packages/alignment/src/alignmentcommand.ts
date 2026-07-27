// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ALIGNMENT_ATTRIBUTE, DEFAULT_ALIGNMENT } from './constants.js';
import {
	normalizeAlignmentValue,
	normalizeAlignmentValueWithDefault,
	type AlignmentAllowedBlockNameSet,
	type AlignmentValue,
} from './alignmentconfig.js';

export interface AlignmentCommandExecuteOptions {
	readonly value?: AlignmentValue | string;
}

/** Applies an alignment attribute to selected block elements. */
export default class AlignmentCommand extends Command {
	constructor(private readonly _allowedBlockNames: AlignmentAllowedBlockNameSet | null = null) {
		super();
	}

	override execute(options: AlignmentCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const value = normalizeAlignmentValue(options.value ?? this.value ?? DEFAULT_ALIGNMENT);
		if (!value) return;

		editor.model.change(writer => {
			const blocks = getSelectedAlignableBlocks(editor.model, editor.model.selection, this._allowedBlockNames);
			for (const block of blocks) {
				writer.setAttribute(ALIGNMENT_ATTRIBUTE, value, block);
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
		this.set('value', value);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedAlignableBlocks(editor.model, editor.model.selection, this._allowedBlockNames).length > 0;
	}

	protected _getValue(): AlignmentValue {
		const editor = this.editor;
		if (!editor) return DEFAULT_ALIGNMENT as AlignmentValue;
		const block = getSelectedAlignableBlocks(editor.model, editor.model.selection, this._allowedBlockNames)[0];
		return normalizeAlignmentValueWithDefault(block?.getAttribute(ALIGNMENT_ATTRIBUTE) ?? DEFAULT_ALIGNMENT);
	}
}

function getSelectedAlignableBlocks(
	document: model.Document,
	selection: model.Selection,
	allowedBlockNames: AlignmentAllowedBlockNameSet | null,
): model.Element[] {
	const selectedElement = selection.getSelectedElement();
	if (
		selectedElement instanceof model.Element &&
		document.schema.isObject(selectedElement) &&
		!isAlignableBlock(document.schema, selectedElement, allowedBlockNames)
	) {
		return [];
	}

	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	const pushBlock = (block: model.Element | null): void => {
		if (!block || seen.has(block)) return;
		if (!isAlignableBlock(document.schema, block, allowedBlockNames)) return;
		seen.add(block);
		blocks.push(block);
	};

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			const block = alignableBlockAtPosition(document.schema, range.start, false, allowedBlockNames);
			pushBlock(block);
			continue;
		}

		const startBlock = alignableBlockAtPosition(document.schema, range.start, false, allowedBlockNames);
		const endBlock = alignableBlockAtPosition(document.schema, range.end, true, allowedBlockNames) ?? startBlock;
		pushBlock(startBlock);
		for (const step of range.getWalker()) {
			if (step.type === 'elementStart') {
				pushBlock(step.item);
			}
		}
		pushBlock(endBlock);
	}
	return blocks;
}

function alignableBlockAtPosition(
	schema: model.Schema,
	position: model.Position,
	preferPrevious: boolean,
	allowedBlockNames: AlignmentAllowedBlockNameSet | null,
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
		return adjacent instanceof model.Element && isAlignableBlock(schema, adjacent, allowedBlockNames) ? adjacent : null;
	}
	let block: model.Element | null = parent instanceof model.Element ? parent : null;
	while (block) {
		if (isAlignableBlock(schema, block, allowedBlockNames)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function isAlignableBlock(
	schema: model.Schema,
	block: model.Element,
	allowedBlockNames: AlignmentAllowedBlockNameSet | null,
): boolean {
	return (
		schema.isBlock(block) &&
		schema.checkAttribute(block, ALIGNMENT_ATTRIBUTE) &&
		(!allowedBlockNames || allowedBlockNames.has(block.name))
	);
}
