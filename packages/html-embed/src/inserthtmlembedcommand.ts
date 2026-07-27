// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { HTML_CONTENT_ATTRIBUTE, HTML_EMBED_MODEL } from './constants.js';
import { normalizeHtmlEmbedContent, wrapHtmlEmbedMarkup } from './embedutils.js';

export interface InsertHtmlEmbedOptions {
	readonly html?: string;
}

/** Inserts or updates an HTML embed widget at the current selection. */
export default class InsertHtmlEmbedCommand extends Command {
	override execute(options: InsertHtmlEmbedOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const html = normalizeHtmlEmbedContent(options.html) ?? wrapHtmlEmbedMarkup('<p></p>');

		editor.model.change(writer => {
			const selectedEmbed = findSelectedHtmlEmbed(editor.model.selection);
			if (selectedEmbed) {
				writer.setAttribute(HTML_CONTENT_ATTRIBUTE, html, selectedEmbed);
				writer.setSelection(writer.createPositionAfter(selectedEmbed));
				return;
			}

			const position = findBlockInsertionPosition(editor.model, editor.model.selection, writer);
			if (!position) return;
			const embed = writer.createElement(HTML_EMBED_MODEL, { [HTML_CONTENT_ATTRIBUTE]: html });
			writer.insert(embed, position);
			writer.setSelection(writer.createPositionAfter(embed));
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (findSelectedHtmlEmbed(editor.model.selection)) return true;
		const root = editor.model.getRoot('main');
		if (!root) return false;
		return editor.model.schema.checkChild(root, HTML_EMBED_MODEL);
	}
}

function findSelectedHtmlEmbed(selection: model.Selection): model.Element | null {
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && selected.name === HTML_EMBED_MODEL) return selected;
	const position = selection.getFirstPosition();
	const parent = position?.parent;
	if (parent instanceof model.Element && parent.name === HTML_EMBED_MODEL) return parent;
	return null;
}

function findBlockInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer | null,
): model.Position | null {
	const selectedBlock = selection.getSelectedElement();
	if (selectedBlock instanceof model.Element) {
		const parent = selectedBlock.parent;
		if (parent && document.schema.checkChild(parent, HTML_EMBED_MODEL)) {
			return writer?.createPositionAfter(selectedBlock) ?? null;
		}
	}

	const position = selection.getFirstPosition();
	if (!position) return null;
	const block = findAncestorBlock(position.parent);
	if (!block?.parent) return null;
	if (!document.schema.checkChild(block.parent, HTML_EMBED_MODEL)) return null;
	return writer ? writer.createPositionAfter(block) : null;
}

function findAncestorBlock(element: model.Element | model.DocumentFragment): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = element;
	while (current instanceof model.Element) {
		if (current.name === 'paragraph' || /^heading/.test(current.name)) return current;
		current = current.parent;
	}
	return null;
}
