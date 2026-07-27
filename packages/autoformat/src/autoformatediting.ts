// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { BoldEditing } from '@editor-clone/basic-styles';
import { CodeEditing } from '@editor-clone/basic-styles';
import { CODE_BLOCK_MODEL } from '@editor-clone/code-block';
import { CodeBlockEditing } from '@editor-clone/code-block';
import { model } from '@editor-clone/engine';
import { HeadingEditing, readHeadingOptions } from '@editor-clone/heading';
import { ItalicEditing } from '@editor-clone/basic-styles';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { readAutoformatConfig } from './autoformatconfig.js';
import {
	matchBlockCodeFence,
	matchBlockHeading,
	matchBlockHorizontalLine,
	matchBlockBlockQuote,
	matchBlockTodoList,
	matchBlockBulletedList,
	matchBlockNumberedList,
	matchInlineBold,
	matchInlineCode,
	matchInlineCodeAcrossCaret,
	matchInlineItalic,
	type BlockAutoformatMatch,
	type InlineAutoformatMatch,
} from './matchers.js';
import { collectTextAfterPosition, collectTextBeforePosition, selectionIsInCodeContext } from './textutils.js';

/** Applies markdown-like typing triggers after text lands in the model. */
export default class AutoformatEditing extends Plugin {
	static override readonly pluginName = 'AutoformatEditing';
	static override readonly requires = [
		ParagraphEditing,
		BoldEditing,
		ItalicEditing,
		CodeEditing,
		HeadingEditing,
		CodeBlockEditing,
	];

	private _applying = false;

	/**
	 * Tracks whether autoformat just fired, so an immediate Backspace
	 * can undo the formatting rather than deleting a character.
	 */
	private _lastAutoformatUndoable = false;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			autoformat: {
				enabled: true,
				formats: {
					bold: true,
					italic: true,
					code: true,
					heading: true,
					codeBlock: true,
					horizontalLine: true,
					blockQuote: true,
					todoList: true,
					bulletedList: true,
					numberedList: true,
				},
			},
		});

		const config = readAutoformatConfig(editor.config.get('autoformat'));
		if (!config.enabled) return;

		// Immediate-backspace-undo: if autoformat just fired and user
		// presses Backspace, undo the autoformat instead of deleting.
		editor.editing.view.on('beforeinput', (evt, rawData) => {
			const data = rawData as { inputType: string; preventDefault: () => void };
			if (!this._lastAutoformatUndoable) return;
			if (data.inputType !== 'deleteContentBackward') {
				// Any other input clears the undo-on-backspace flag.
				this._lastAutoformatUndoable = false;
				return;
			}
			// Execute undo to revert the autoformat.
			this._lastAutoformatUndoable = false;
			evt.stop();
			data.preventDefault();
			editor.execute('undo');
		}, { priority: 'highest' });

		editor.editing.view.on('keydown', (evt, rawData) => {
			const data = rawData as KeyboardEvent;
			if (!this._lastAutoformatUndoable) return;
			if (data.key !== 'Escape') return;
			this._lastAutoformatUndoable = false;
			evt.stop();
			data.preventDefault();
			editor.execute('undo');
		}, { priority: 'highest' });

		// Clear the flag on any model change not triggered by autoformat.
		editor.model.on('change:data', () => {
			if (!this._applying) {
				this._lastAutoformatUndoable = false;
			}
		});

		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			if (!shouldCheckAutoformat(args[0] as model.ChangeDataPayload | undefined)) return;
			if (this._applying || editor.editing.view.isComposing) return;
			const selection = editor.model.selection;
			if (!selection.isCollapsed) return;
			if (selectionIsInCodeContext(selection, editor.model.schema)) return;

			const position = selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			const before = collectTextBeforePosition(position);
			if (before === null) return;
			const after = collectTextAfterPosition(position) ?? '';

			const inlineBold = config.formats.bold ? matchInlineBold(before) : null;
			if (inlineBold) {
				this._applyInlineAttribute('bold', position.parent, inlineBold, position.offset);
				return;
			}

			const inlineItalic = config.formats.italic ? matchInlineItalic(before) : null;
			if (inlineItalic) {
				this._applyInlineAttribute('italic', position.parent, inlineItalic, position.offset);
				return;
			}

			const inlineCode = config.formats.code ? matchInlineCode(before) ?? matchInlineCodeAcrossCaret(before, after) : null;
			if (inlineCode) {
				this._applyInlineAttribute('code', position.parent, inlineCode, position.offset);
				return;
			}

			const blockHeading = config.formats.heading ? matchBlockHeading(before, position.offset) : null;
			if (blockHeading) {
				this._applyBlockMatch(position, blockHeading);
				return;
			}

			const blockCode = config.formats.codeBlock ? matchBlockCodeFence(before, position.offset) : null;
			if (blockCode) {
				this._applyBlockMatch(position, blockCode);
				return;
			}

			const blockHR = config.formats.horizontalLine ? matchBlockHorizontalLine(before, position.offset) : null;
			if (blockHR) {
				this._applyBlockMatch(position, blockHR);
				return;
			}

			const blockQuoteMatch = config.formats.blockQuote ? matchBlockBlockQuote(before, position.offset) : null;
			if (blockQuoteMatch) {
				this._applyBlockMatch(position, blockQuoteMatch);
				return;
			}

			const todoMatch = config.formats.todoList ? matchBlockTodoList(before, position.offset) : null;
			if (todoMatch) {
				this._applyBlockMatch(position, todoMatch);
				return;
			}

			const bulletMatch = config.formats.bulletedList ? matchBlockBulletedList(before, position.offset) : null;
			if (bulletMatch) {
				this._applyBlockMatch(position, bulletMatch);
				return;
			}

			const numberedMatch = config.formats.numberedList ? matchBlockNumberedList(before, position.offset) : null;
			if (numberedMatch) {
				this._applyBlockMatch(position, numberedMatch);
			}
		});
	}

	private _applyInlineAttribute(
		attribute: 'bold' | 'italic' | 'code',
		parent: model.Element,
		match: InlineAutoformatMatch,
		caretOffset: number,
	): void {
		const editor = this.editor;
		if (!editor.model.schema.checkAttribute('$text', attribute)) return;
		if (hasIntersectingInlineFormatting(parent, match.contentStart, match.contentEnd, attribute)) return;

		this._applying = true;
		editor.model.enqueueChange(writer => {
			const leadingStart = model.Position.fromParentAndOffset(parent, match.markerStart);
			const leadingEnd = model.Position.fromParentAndOffset(parent, match.contentStart);
			const trailingStart = model.Position.fromParentAndOffset(parent, match.contentEnd);
			const trailingEnd = model.Position.fromParentAndOffset(parent, match.markerEnd);

			writer.remove(new model.Range(trailingStart, trailingEnd));
			writer.remove(new model.Range(leadingStart, leadingEnd));

			const contentLength = match.contentEnd - match.contentStart;
			const formattedStart = model.Position.fromParentAndOffset(parent, match.markerStart);
			const formattedEnd = model.Position.fromParentAndOffset(parent, match.markerStart + contentLength);
			writer.setAttribute(attribute, true, new model.Range(formattedStart, formattedEnd));

			const removedMarkerLength = (match.contentStart - match.markerStart) + (match.markerEnd - match.contentEnd);
			const nextOffset = match.trailingSpace ? caretOffset - removedMarkerLength : formattedEnd.offset;
			writer.setSelection(model.Position.fromParentAndOffset(parent, nextOffset));
		});
		queueMicrotask(() => {
			this._applying = false;
			this._lastAutoformatUndoable = true;
		});
	}

	private _applyBlockMatch(position: model.Position, match: BlockAutoformatMatch): void {
		const editor = this.editor;
		const block = findTextBlockAtPosition(editor.model.schema, position);
		if (!block) return;
		const typingAttributes = new Map(editor.model.selection.getAttributes());

		this._applying = true;
		editor.model.enqueueChange(writer => {
			let targetBlock = block;
			if (match.kind === 'heading') {
				const target = match.headingModel ?? null;
				if (!target || !canUseHeading(editor, target)) return;
				removeBlockAutoformatPrefix(writer, targetBlock, match.prefixLength);
				if (targetBlock.name !== target) targetBlock = writer.rename(targetBlock, target);
				writer.setSelection(writer.createPositionAt(targetBlock, 0));
				restoreTypingAttributes(writer, editor.model.schema, targetBlock, typingAttributes);
				return;
			}

			if (match.kind === 'horizontalLine') {
				if (!editor.model.schema.checkChild(targetBlock.parent!, 'horizontalLine')) return;
				removeBlockAutoformatPrefix(writer, targetBlock, match.prefixLength);
				const hr = writer.createElement('horizontalLine');
				writer.insert(hr, writer.createPositionBefore(targetBlock));
				writer.remove(targetBlock);
				return;
			}

			if (match.kind === 'blockQuote') {
				if (!editor.model.schema.checkChild(targetBlock.parent!, 'blockQuote')) return;
				removeBlockAutoformatPrefix(writer, targetBlock, match.prefixLength);
				const quote = writer.createElement('blockQuote');
				writer.insert(quote, writer.createPositionBefore(targetBlock));
				writer.move(writer.createRangeOn(targetBlock), writer.createPositionAt(quote, 0));
				writer.setSelection(writer.createPositionAt(targetBlock, 0));
				return;
			}

			if (match.kind === 'todoList') {
				if (!editor.model.schema.checkChild(targetBlock.parent!, 'todoListItem')) return;
				removeBlockAutoformatPrefix(writer, targetBlock, match.prefixLength);
				if (targetBlock.name !== 'todoListItem') targetBlock = writer.rename(targetBlock, 'todoListItem');
				writer.setAttribute('checked', match.checked ?? false, targetBlock);
				writer.setSelection(writer.createPositionAt(targetBlock, 0));
				restoreTypingAttributes(writer, editor.model.schema, targetBlock, typingAttributes);
				return;
			}

			if (match.kind === 'bulletedList' || match.kind === 'numberedList') {
				const listType = match.kind === 'bulletedList' ? 'bulleted' : 'numbered';
				// Check if the list editing allows list items (listItem element in schema).
				if (!editor.model.schema.checkChild(targetBlock.parent!, 'listItem')) {
					// Fallback: try renaming to listItem if allowed by schema.
					if (!editor.model.schema.isRegistered('listItem')) return;
				}
				removeBlockAutoformatPrefix(writer, targetBlock, match.prefixLength);
				if (targetBlock.name !== 'listItem') targetBlock = writer.rename(targetBlock, 'listItem');
				writer.setAttribute('listType', listType, targetBlock);
				writer.setAttribute('listIndent', 0, targetBlock);
				if (match.startIndex !== undefined && match.startIndex > 1) {
					writer.setAttribute('listStart', match.startIndex, targetBlock);
				}
				writer.setSelection(writer.createPositionAt(targetBlock, 0));
				restoreTypingAttributes(writer, editor.model.schema, targetBlock, typingAttributes);
				return;
			}

			if (!editor.model.schema.checkChild(targetBlock.parent!, CODE_BLOCK_MODEL)) return;
			removeBlockAutoformatPrefix(writer, targetBlock, match.prefixLength);
			if (targetBlock.name !== CODE_BLOCK_MODEL) targetBlock = writer.rename(targetBlock, CODE_BLOCK_MODEL);
			writer.setAttribute('language', match.language ?? 'plaintext', targetBlock);
			writer.setSelection(writer.createPositionAt(targetBlock, 0));
			restoreTypingAttributes(writer, editor.model.schema, targetBlock, typingAttributes);
		});
		queueMicrotask(() => {
			this._applying = false;
			this._lastAutoformatUndoable = true;
		});
	}
}

function hasIntersectingInlineFormatting(
	parent: model.Element,
	contentStart: number,
	contentEnd: number,
	attribute: 'bold' | 'italic' | 'code',
): boolean {
	const formattingAttributes = new Set(['bold', 'italic', 'code']);
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const childStart = child.startOffset ?? 0;
		const childEnd = childStart + child.offsetSize;
		if (childStart >= contentEnd || childEnd <= contentStart) continue;
		for (const [key, value] of child.getAttributes()) {
			if (key !== attribute && formattingAttributes.has(key) && value) return true;
		}
	}
	return false;
}

function removeBlockAutoformatPrefix(writer: model.Writer, block: model.Element, prefixLength: number): void {
	const prefixEnd = writer.createPositionAt(block, prefixLength);
	writer.remove(new model.Range(writer.createPositionAt(block, 0), prefixEnd));
}

function shouldCheckAutoformat(payload: model.ChangeDataPayload | undefined): boolean {
	if (payload?.isUndoRedo) return false;
	if (!payload || payload.isDocumentReset) return true;
	const text = payload.inputText;
	if (text === null || text === undefined) return true;
	// Most rules fire after a syntactic marker lands. Inline code also needs
	// to fire when content is typed between two already-present backticks.
	return /[\s*#`_\->+\]\p{L}\p{N}.,;:!?)\}…]/u.test(text);
}

function canUseHeading(editor: Plugin['editor'], modelName: string): boolean {
	const options = readHeadingOptions(editor);
	return options.some(option => option.model === modelName);
}

function findTextBlockAtPosition(schema: model.Schema, position: model.Position): model.Element | null {
	let current: model.Element | model.DocumentFragment | null | undefined = position.parent;
	while (current) {
		if (current instanceof model.Element && current.name !== '$root' && schema.isBlock(current)) {
			return current;
		}
		current = current.parent as model.Element | model.DocumentFragment | null | undefined;
	}
	return null;
}

function restoreTypingAttributes(
	writer: model.Writer,
	schema: model.Schema,
	targetBlock: model.Element,
	attributes: ReadonlyMap<string, unknown>,
): void {
	for (const [key, value] of attributes) {
		if (!schema.checkAttribute('$text', key) && !schema.checkAttribute(targetBlock, key)) continue;
		writer.setSelectionAttribute(key, value);
	}
}
