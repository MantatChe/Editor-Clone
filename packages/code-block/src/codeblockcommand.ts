// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { DEFAULT_CODE_BLOCK_LANGUAGE, CODE_BLOCK_MODEL } from './constants.js';
import { normalizeCodeBlockLanguage } from './codeblockconfig.js';
import { findCodeBlockAtPosition } from './codeblockutils.js';

export interface CodeBlockCommandExecuteOptions {
	readonly language?: string;
}

/** Toggles selected text blocks between codeBlock and paragraph; updates the block language. */
export default class CodeBlockCommand extends Command {
	override execute(options: CodeBlockCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const language = normalizeCodeBlockLanguage(options.language ?? this.value ?? DEFAULT_CODE_BLOCK_LANGUAGE);
		const explicitLanguage = options.language !== undefined;

		editor.model.change(writer => {
			const blocks = getSelectedTextBlocks(editor.model, editor.model.selection).filter(block =>
				canConvertToCodeBlock(editor.model.schema, block),
			);
			if (blocks.length === 0) return;

			const allAreCodeBlocks = blocks.every(block => block.name === CODE_BLOCK_MODEL);
			// Toggle off: if the selection is already entirely code blocks AND the
			// caller did not request a specific language switch, convert them back
			// to paragraph. This makes the command a real toggle (cf. bold, italic,
			// blockquote, list — all toggle off when re-applied to themselves).
			if (allAreCodeBlocks && !explicitLanguage) {
				let last: model.Element | null = null;
				for (const block of blocks) {
					last = convertCodeBlockToParagraph(writer, block);
				}
				if (last) {
					const offset = Math.min(
						editor.model.selection.getLastPosition()?.offset ?? last.maxOffset,
						last.maxOffset,
					);
					writer.setSelection(writer.createPositionAt(last, offset));
				}
				return;
			}

			let last: model.Element | null = null;
			for (const block of blocks) {
				last = block.name === CODE_BLOCK_MODEL ? block : replaceWithCodeBlock(writer, block);
				writer.setAttribute('language', language, last);
			}

			if (last) {
				const offset = Math.min(
					editor.model.selection.getLastPosition()?.offset ?? last.maxOffset,
					last.maxOffset,
				);
				writer.setSelection(writer.createPositionAt(last, offset));
			}
		});
		this.set('value', language);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		return getSelectedTextBlocks(editor.model, editor.model.selection).some(block =>
			canConvertToCodeBlock(editor.model.schema, block),
		);
	}

	protected _getValue(): string {
		const editor = this.editor;
		if (!editor) return DEFAULT_CODE_BLOCK_LANGUAGE;
		const block = findCodeBlockAtPosition(editor.model.selection.getFirstPosition());
		return normalizeCodeBlockLanguage(block?.getAttribute('language') ?? DEFAULT_CODE_BLOCK_LANGUAGE);
	}
}

function replaceWithCodeBlock(writer: model.Writer, block: model.Element): model.Element {
	return writer.rename(block, CODE_BLOCK_MODEL);
}

function convertCodeBlockToParagraph(writer: model.Writer, block: model.Element): model.Element {
	const renamed = writer.rename(block, 'paragraph');
	normalizeRawNewlinesInTextBlock(writer, renamed, writer.model.schema);
	// Strip codeBlock-only attributes so the resulting paragraph round-trips
	// cleanly through the data pipeline (paragraphs don't know about them).
	if (renamed.hasAttribute('language')) writer.removeAttribute('language', renamed);
	if (renamed.hasAttribute('codeTitle')) writer.removeAttribute('codeTitle', renamed);
	if (renamed.hasAttribute('codeLineNumbers')) writer.removeAttribute('codeLineNumbers', renamed);
	return renamed;
}

function getSelectedTextBlocks(document: model.Document, selection: model.Selection): model.Element[] {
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
		for (let i = Math.min(startIndex, endIndex); i <= Math.max(startIndex, endIndex); i++) {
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
	while (block) {
		if (isTextBlock(schema, block)) return block;
		block = block.parent instanceof model.Element ? block.parent : null;
	}
	return null;
}

function isTextBlock(schema: model.Schema, block: model.Element): boolean {
	return schema.isBlock(block) && schema.checkChild(block, '$text');
}

function canConvertToCodeBlock(schema: model.Schema, block: model.Element): boolean {
	if (block.name === CODE_BLOCK_MODEL) return true;
	return schema.isRegistered(CODE_BLOCK_MODEL) && !!block.parent && schema.checkChild(block.parent, CODE_BLOCK_MODEL);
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
