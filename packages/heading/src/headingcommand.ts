// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { PARAGRAPH_MODEL, type HeadingOption } from './headingconfig.js';

export interface HeadingCommandExecuteOptions {
	readonly value?: string;
}

const HEADING_RESET_INLINE_ATTRIBUTES = ['fontSize'] as const;

/** Converts selected top-level text blocks between paragraph and heading elements. */
export default class HeadingCommand extends Command {
	private readonly _allowedModels: Set<string>;

	constructor(options: readonly HeadingOption[]) {
		super();
		this._allowedModels = new Set(options.map(option => option.model));
	}

	override execute(options: HeadingCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const target = normalizeTarget(options.value, this._allowedModels);
		if (!target) return;

		editor.model.change(writer => {
			const blocks = getSelectedBlocks(editor.model, editor.model.selection).filter(block =>
				canConvertBlock(editor.model.schema, block, target),
			);
			if (blocks.length === 0) return;

			let lastRenamed: model.Element | null = null;
			for (const block of blocks) {
				if (block.name === target) {
					lastRenamed = block;
					if (target !== PARAGRAPH_MODEL) removeHeadingResetInlineAttributes(writer, lastRenamed);
					continue;
				}
				lastRenamed = writer.rename(block, target);
				normalizeRawNewlinesInTextBlock(writer, lastRenamed, editor.model.schema);
				if (target !== PARAGRAPH_MODEL) removeHeadingResetInlineAttributes(writer, lastRenamed);
			}

			if (lastRenamed) {
				const oldLast = blocks[blocks.length - 1]!;
				const freshLast = lastRenamed.name === target ? lastRenamed : oldLast;
				const offset = Math.min(
					editor.model.selection.getLastPosition()?.offset ?? freshLast.maxOffset,
					freshLast.maxOffset,
				);
				writer.setSelection(writer.createPositionAt(freshLast, offset));
				if (target !== PARAGRAPH_MODEL) {
					for (const attribute of HEADING_RESET_INLINE_ATTRIBUTES) writer.removeSelectionAttribute(attribute);
				}
			}
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedBlocks(editor.model, editor.model.selection).some(block =>
			[...this._allowedModels].some(modelName => canConvertBlock(editor.model.schema, block, modelName)),
		);
	}

	protected _getValue(): string {
		const editor = this.editor;
		if (!editor) return PARAGRAPH_MODEL;
		const blocks = getSelectedBlocks(editor.model, editor.model.selection);
		const first = blocks[0];
		if (!first) return PARAGRAPH_MODEL;
		return this._allowedModels.has(first.name) ? first.name : PARAGRAPH_MODEL;
	}
}

export function getSelectedBlocks(document: model.Document, selection: model.Selection): model.Element[] {
	const root = document.getRoot('main');
	if (!root) return [];
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();

	for (const range of selection.getRanges()) {
		if (range.isCollapsed) {
			const block = textBlockAtPosition(document.schema, range.start, false);
			if (block && !seen.has(block)) {
				seen.add(block);
				blocks.push(block);
			}
			continue;
		}

		const startBlock = textBlockAtPosition(document.schema, range.start, false);
		const endBlock = textBlockAtPosition(document.schema, range.end, true) ?? startBlock;
		if (!startBlock || !endBlock || startBlock.parent !== endBlock.parent) continue;
		const parent = startBlock.parent;
		if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) continue;

		const startIndex = parent.getChildIndex(startBlock);
		const endIndex = parent.getChildIndex(endBlock);
		if (startIndex === null || endIndex === null) continue;
		const from = Math.min(startIndex, endIndex);
		const to = Math.max(startIndex, endIndex);
		for (let i = from; i <= to; i++) {
			const child = parent.getChild(i);
			if (child instanceof model.Element && isTextBlock(document.schema, child) && !seen.has(child)) {
				seen.add(child);
				blocks.push(child);
			}
		}
	}

	return blocks;
}

function textBlockAtPosition(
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
		return adjacent instanceof model.Element && isTextBlock(schema, adjacent) ? adjacent : null;
	}

	let block: model.Element | null = parent instanceof model.Element ? parent : null;
	if (preferPrevious && block && position.offset === 0 && isTextBlock(schema, block)) {
		return previousSiblingTextBlock(schema, block);
	}
	while (block) {
		if (isTextBlock(schema, block)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function previousSiblingTextBlock(schema: model.Schema, block: model.Element): model.Element | null {
	const parent = block.parent;
	if (!(parent instanceof model.Element) && !(parent instanceof model.DocumentFragment)) return null;
	const index = parent.getChildIndex(block);
	if (index === null) return null;

	for (let i = index - 1; i >= 0; i--) {
		const sibling = parent.getChild(i);
		if (sibling instanceof model.Element && isTextBlock(schema, sibling)) return sibling;
	}

	return null;
}

function isTextBlock(schema: model.Schema, block: model.Element): boolean {
	return schema.isBlock(block) && schema.checkChild(block, '$text');
}

function canConvertBlock(schema: model.Schema, block: model.Element, target: string): boolean {
	if (target === block.name) return true;
	if (target === PARAGRAPH_MODEL)
		return schema.isRegistered(PARAGRAPH_MODEL) && schema.checkChild(block.parent!, PARAGRAPH_MODEL);
	return schema.isRegistered(target) && schema.checkChild(block.parent!, target);
}

function normalizeTarget(value: string | undefined, allowedModels: ReadonlySet<string>): string | null {
	const target = value || PARAGRAPH_MODEL;
	return allowedModels.has(target) ? target : null;
}

function removeHeadingResetInlineAttributes(writer: model.Writer, block: model.Element): void {
	for (const text of getTextDescendants(block)) {
		for (const attribute of HEADING_RESET_INLINE_ATTRIBUTES) {
			if (!text.hasAttribute(attribute)) continue;
			writer.removeAttribute(attribute, writer.createRangeOn(text));
		}
	}
}

function getTextDescendants(element: model.Element): model.Text[] {
	const texts: model.Text[] = [];
	for (const child of element.getChildren()) {
		if (child instanceof model.Text) {
			texts.push(child);
			continue;
		}
		if (child instanceof model.Element) {
			texts.push(...getTextDescendants(child));
		}
	}
	return texts;
}

function normalizeRawNewlinesInTextBlock(
	writer: model.Writer,
	block: model.Element,
	schema: model.Schema,
): void {
	const hardBreakModel = 'hardBreak';
	const canInsertHardBreak = schema.isRegistered(hardBreakModel) && schema.checkChild(block, hardBreakModel);
	const textChildren = [...block.getChildren()].filter((child): child is model.Text => child instanceof model.Text);

	for (let i = textChildren.length - 1; i >= 0; i--) {
		const child = textChildren[i]!;
		if (!child.data.includes('\n')) continue;
		const startOffset = child.startOffset ?? 0;
		const attributes = Object.fromEntries(child.getAttributes());
		const parts = child.data.split('\n');

		writer.remove(child);

		let offset = startOffset;
		for (let partIndex = 0; partIndex < parts.length; partIndex++) {
			const part = parts[partIndex]!;
			if (part) {
				writer.insertText(part, attributes, block, offset);
				offset += part.length;
			}
			if (partIndex < parts.length - 1) {
				if (canInsertHardBreak) {
					writer.insertElement(hardBreakModel, {}, block, offset);
				} else {
					writer.insertText(' ', attributes, block, offset);
				}
				offset += 1;
			}
		}
	}
}
