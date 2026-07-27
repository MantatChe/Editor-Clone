// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import {
	AUDIO_ASSET_ID_ATTRIBUTE,
	AUDIO_EMBED_COMMAND,
	AUDIO_EMBED_MODEL,
	AUDIO_MIME_TYPE_ATTRIBUTE,
	AUDIO_SOURCE_ATTRIBUTE,
	AUDIO_TITLE_ATTRIBUTE,
} from './constants.js';
import {
	audioModelAttributes,
	normalizeAudioAssetId,
	normalizeAudioEmbedAttributes,
	normalizeAudioMimeType,
	normalizeAudioSource,
	normalizeAudioTitle,
	writeModelAudioEmbedAttributes,
	type AudioEmbedAttributes,
} from './audioembedutils.js';

export interface InsertAudioEmbedOptions {
	readonly src?: string | null;
	readonly assetId?: string | null;
	readonly mimeType?: string | null;
	readonly title?: string | null;
}

export interface InsertAudioEmbedCommandValue extends AudioEmbedAttributes {}

/** Inserts or updates an audio embed from a URL or uploaded audio asset reference. */
export default class InsertAudioEmbedCommand extends Command {
	override execute(options: InsertAudioEmbedOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;

		let changed = false;
		editor.model.change(writer => {
			const selected = findSelectedAudioEmbed(editor.model.selection);
			const next = resolveCommandAttributes(options, selected);
			if (!next) return;

			if (selected) {
				writeModelAudioEmbedAttributes(writer, selected, next);
				writer.setSelection(writer.createPositionAfter(selected));
				changed = true;
				return;
			}

			const position = findBlockInsertionPosition(editor.model, editor.model.selection, writer);
			if (!position) return;
			const embed = writer.createElement(AUDIO_EMBED_MODEL, audioModelAttributes(next));
			writer.insert(embed, position);
			writer.setSelection(writer.createPositionAfter(embed));
			changed = true;
		});

		if (changed) editor.editing.forceRender();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (findSelectedAudioEmbed(editor.model.selection)) return true;
		const root = editor.model.getRoot('main');
		if (root && editor.model.schema.checkChild(root, AUDIO_EMBED_MODEL)) return true;
		const position = editor.model.selection.getFirstPosition();
		const block = position ? findAncestorBlock(position.parent) : null;
		return !!block?.parent && editor.model.schema.checkChild(block.parent, AUDIO_EMBED_MODEL);
	}

	protected _getValue(): InsertAudioEmbedCommandValue | null {
		const editor = this.editor;
		if (!editor) return null;
		const selected = findSelectedAudioEmbed(editor.model.selection);
		return selected ? readExistingAudioAttributes(selected) : null;
	}
}

export function findSelectedAudioEmbed(selection: model.Selection): model.Element | null {
	const selected = selection.getSelectedElement();
	if (isAudioEmbedElement(selected)) return selected;
	const position = selection.getFirstPosition();
	if (isAudioEmbedElement(position?.parent)) return position.parent;
	return null;
}

function resolveCommandAttributes(
	options: InsertAudioEmbedOptions,
	selected: model.Element | null,
): AudioEmbedAttributes | null {
	const existing = selected ? readExistingAudioAttributes(selected) : null;
	return normalizeAudioEmbedAttributes({
		src: Object.prototype.hasOwnProperty.call(options, 'src') ? options.src : existing?.src,
		assetId: Object.prototype.hasOwnProperty.call(options, 'assetId') ? options.assetId : existing?.assetId,
		mimeType: Object.prototype.hasOwnProperty.call(options, 'mimeType') ? options.mimeType : existing?.mimeType,
		title: Object.prototype.hasOwnProperty.call(options, 'title') ? options.title : existing?.title,
	});
}

function readExistingAudioAttributes(element: model.Element): AudioEmbedAttributes {
	return {
		src: normalizeAudioSource(element.getAttribute(AUDIO_SOURCE_ATTRIBUTE)),
		assetId: normalizeAudioAssetId(element.getAttribute(AUDIO_ASSET_ID_ATTRIBUTE)),
		mimeType: normalizeAudioMimeType(element.getAttribute(AUDIO_MIME_TYPE_ATTRIBUTE)),
		title: normalizeAudioTitle(element.getAttribute(AUDIO_TITLE_ATTRIBUTE)),
	};
}

function isAudioEmbedElement(value: unknown): value is model.Element {
	return value instanceof model.Element && value.name === AUDIO_EMBED_MODEL;
}

function findBlockInsertionPosition(
	document: model.Document,
	selection: model.Selection,
	writer: model.Writer,
): model.Position | null {
	const selected = selection.getSelectedElement();
	if (
		selected instanceof model.Element &&
		selected.parent &&
		document.schema.checkChild(selected.parent, AUDIO_EMBED_MODEL)
	) {
		return writer.createPositionAfter(selected);
	}

	const position = selection.getFirstPosition();
	if (position) {
		const block = findAncestorBlock(position.parent);
		if (block?.parent && document.schema.checkChild(block.parent, AUDIO_EMBED_MODEL)) {
			return writer.createPositionAfter(block);
		}
	}

	const root = document.getRoot('main');
	return root && document.schema.checkChild(root, AUDIO_EMBED_MODEL) ? writer.createPositionAt(root, 'end') : null;
}

function findAncestorBlock(element: model.Element | model.DocumentFragment): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = element;
	while (current instanceof model.Element) {
		if (current.name === AUDIO_EMBED_MODEL || current.name === 'paragraph' || /^heading/.test(current.name))
			return current;
		current = current.parent;
	}
	return null;
}

export { AUDIO_EMBED_COMMAND };
