// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { MEDIA_EMBED_MODEL } from './constants.js';
import { modelAttributesFromResolution, writeModelMediaEmbedAttributes } from './embedutils.js';
import { resolveAutoMediaEmbedForEditor, resolveMediaEmbedForEditor } from './mediaproviders.js';

export interface InsertMediaEmbedOptions {
	readonly url?: string;
}

/** Inserts or updates a media embed widget from a supported provider URL. */
export default class InsertMediaEmbedCommand extends Command {
	isAutoEmbedAllowed(url: string): boolean {
		const editor = this.editor;
		return editor ? resolveAutoMediaEmbedForEditor(editor, url) !== null : false;
	}

	override execute(options: InsertMediaEmbedOptions = {}): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const resolution = resolveMediaEmbedForEditor(editor, options.url ?? '');
		if (!resolution) return false;

		let changed = false;
		editor.model.change(writer => {
			const selectedEmbed = findSelectedMediaEmbed(editor.model.selection);
			if (selectedEmbed) {
				writeModelMediaEmbedAttributes(writer, selectedEmbed, resolution);
				writer.setSelection(writer.createPositionAfter(selectedEmbed));
				changed = true;
				return;
			}

			if (selectionIsInsideTable(editor.model.selection)) return;

			const selectedWidget = editor.model.selection.getSelectedElement();
			if (
				selectedWidget instanceof model.Element &&
				selectedWidget.parent &&
				editor.model.schema.isObject(selectedWidget) &&
				editor.model.schema.checkChild(selectedWidget.parent, MEDIA_EMBED_MODEL)
			) {
				const position = writer.createPositionBefore(selectedWidget);
				const embed = writer.createElement(MEDIA_EMBED_MODEL, modelAttributesFromResolution(resolution));
				writer.remove(selectedWidget);
				writer.insert(embed, position);
				writer.setSelection(writer.createPositionAfter(embed));
				changed = true;
				return;
			}

			const target = findBlockInsertionTarget(editor.model, editor.model.selection, writer);
			if (!target) return;
			const embed = writer.createElement(MEDIA_EMBED_MODEL, modelAttributesFromResolution(resolution));
			if (target.replaceBlock) {
				const position = writer.createPositionBefore(target.replaceBlock);
				writer.remove(target.replaceBlock);
				writer.insert(embed, position);
			} else {
				writer.insert(embed, target.position);
			}
			writer.setSelection(writer.createPositionAfter(embed));
			changed = true;
		});
		if (changed) editor.editing.forceRender();
		return changed;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (findSelectedMediaEmbed(editor.model.selection)) return true;
		if (selectionIsInsideTable(editor.model.selection)) return false;
		const root = editor.model.getRoot('main');
		if (!root) return false;
		return editor.model.schema.checkChild(root, MEDIA_EMBED_MODEL);
	}
}

function selectionIsInsideTable(selection: model.Selection): boolean {
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element) {
		return selected.parent ? hasAncestorNamed(selected.parent, 'table') : false;
	}
	const position = selection.getFirstPosition();
	return position ? hasAncestorNamed(position.parent, 'table') : false;
}

function hasAncestorNamed(node: model.Element | model.DocumentFragment, name: string): boolean {
	let current: model.Element | model.DocumentFragment | null = node;
	while (current) {
		if (current instanceof model.Element && current.name === name) return true;
		current = current.parent ?? null;
	}
	return false;
}

function findSelectedMediaEmbed(selection: model.Selection): model.Element | null {
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && selected.name === MEDIA_EMBED_MODEL) return selected;
	const position = selection.getFirstPosition();
	const parent = position?.parent;
	if (parent instanceof model.Element && parent.name === MEDIA_EMBED_MODEL) return parent;
	return null;
}

interface BlockInsertionTarget {
	readonly position: model.Position;
	readonly replaceBlock?: model.Element;
}

function findBlockInsertionTarget(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer | null,
): BlockInsertionTarget | null {
	const selectedBlock = selection.getSelectedElement();
	if (selectedBlock instanceof model.Element) {
		const parent = selectedBlock.parent;
		if (parent && document.schema.checkChild(parent, MEDIA_EMBED_MODEL)) {
			const position = writer?.createPositionAfter(selectedBlock) ?? null;
			return position ? { position } : null;
		}
	}

	const position = selection.getFirstPosition();
	if (!position) return null;
	const block = findAncestorBlock(position.parent);
	if (!block?.parent) return null;
	if (!document.schema.checkChild(block.parent, MEDIA_EMBED_MODEL)) return null;
	if (!writer) return null;
	if (isReplaceableEmptyBlock(block)) {
		return { position: writer.createPositionBefore(block), replaceBlock: block };
	}
	return { position: writer.createPositionAfter(block) };
}

function findAncestorBlock(element: model.Element | model.DocumentFragment): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = element;
	while (current instanceof model.Element) {
		if (current.name === 'paragraph' || /^heading/.test(current.name)) return current;
		current = current.parent;
	}
	return null;
}

function isReplaceableEmptyBlock(block: model.Element): boolean {
	return block.isEmpty && (block.name === 'paragraph' || /^heading/.test(block.name));
}
