// SPDX-License-Identifier: MIT

import { Command, type Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { LINK_HREF_ATTRIBUTE, RICH_EMBED_CARD_COMMAND, RICH_EMBED_CARD_MODEL } from './constants.js';
import {
	hasRichEmbedCardMetadata,
	normalizeRichEmbedCardAttributes,
	normalizeRichCardDescription,
	normalizeRichCardImage,
	normalizeRichCardProvider,
	normalizeRichCardTitle,
	normalizeRichCardUrl,
	readRichCardFromModel,
	readRichCardMetadataResolver,
	richCardModelAttributes,
	writeRichCardModelAttributes,
	type RichEmbedCardAttributes,
	type RichEmbedCardMetadata,
} from './richcardutils.js';

export interface InsertRichEmbedCardOptions extends RichEmbedCardMetadata {
	readonly url?: string | null;
	readonly forceCard?: boolean;
}

export interface InsertRichEmbedCardCommandValue extends RichEmbedCardAttributes {}

/** Inserts or updates a metadata-backed rich embed card. */
export default class InsertRichEmbedCardCommand extends Command {
	override async execute(options: InsertRichEmbedCardOptions = {}): Promise<void> {
		const editor = this.editor;
		if (!editor) return;

		const selected = findSelectedRichEmbedCard(editor.model.selection);
		const resolved = await resolveCommandAttributes(editor, options, selected);
		if (!resolved) return;

		if (!selected && !options.forceCard && !hasRichEmbedCardMetadata(resolved)) {
			insertRichCardFallbackLink(editor, resolved.url);
			return;
		}

		let changed = false;
		editor.model.change(writer => {
			const currentSelected = findSelectedRichEmbedCard(editor.model.selection) ?? selected;
			if (currentSelected?.parent) {
				writeRichCardModelAttributes(writer, currentSelected, resolved);
				writer.setSelection(writer.createPositionAfter(currentSelected));
				changed = true;
				return;
			}

			const position = findBlockInsertionPosition(editor.model, editor.model.selection, writer);
			if (!position) return;
			const card = writer.createElement(RICH_EMBED_CARD_MODEL, richCardModelAttributes(resolved));
			writer.insert(card, position);
			writer.setSelection(writer.createPositionAfter(card));
			changed = true;
		});

		if (changed) editor.editing.forceRender();
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		if (findSelectedRichEmbedCard(editor.model.selection)) return true;
		const root = editor.model.getRoot('main');
		if (root && editor.model.schema.checkChild(root, RICH_EMBED_CARD_MODEL)) return true;
		const position = editor.model.selection.getFirstPosition();
		const block = position ? findAncestorBlock(position.parent) : null;
		return !!block?.parent && editor.model.schema.checkChild(block.parent, RICH_EMBED_CARD_MODEL);
	}

	protected _getValue(): InsertRichEmbedCardCommandValue | null {
		const editor = this.editor;
		if (!editor) return null;
		const selected = findSelectedRichEmbedCard(editor.model.selection);
		return selected ? readRichCardFromModel(selected) : null;
	}
}

export function findSelectedRichEmbedCard(selection: model.Selection): model.Element | null {
	const selected = selection.getSelectedElement();
	if (isRichEmbedCardElement(selected)) return selected;
	const position = selection.getFirstPosition();
	if (isRichEmbedCardElement(position?.parent)) return position.parent;
	return null;
}

export function insertRichCardFallbackLink(editor: Editor, url: string): void {
	const normalized = normalizeRichCardUrl(url);
	if (!normalized) return;
	editor.model.change(writer => {
		const position = findBlockInsertionPosition(editor.model, editor.model.selection, writer);
		if (!position) return;
		const paragraph = writer.createElement('paragraph');
		const textAttributes = editor.model.schema.checkAttribute('$text', LINK_HREF_ATTRIBUTE)
			? { [LINK_HREF_ATTRIBUTE]: normalized }
			: undefined;
		writer.append(writer.createText(normalized, textAttributes), paragraph);
		writer.insert(paragraph, position);
		writer.setSelection(writer.createPositionAfter(paragraph));
	});
	editor.editing.forceRender();
}

async function resolveCommandAttributes(
	editor: Editor,
	options: InsertRichEmbedCardOptions,
	selected: model.Element | null,
): Promise<RichEmbedCardAttributes | null> {
	const existing = selected ? readRichCardFromModel(selected) : null;
	const url = normalizeRichCardUrl(
		Object.prototype.hasOwnProperty.call(options, 'url') ? options.url : existing?.url,
	);
	if (!url) return null;

	let attrs = normalizeRichEmbedCardAttributes({
		url,
		title: Object.prototype.hasOwnProperty.call(options, 'title') ? options.title : existing?.title,
		description: Object.prototype.hasOwnProperty.call(options, 'description')
			? options.description
			: existing?.description,
		image: Object.prototype.hasOwnProperty.call(options, 'image') ? options.image : existing?.image,
		provider: Object.prototype.hasOwnProperty.call(options, 'provider') ? options.provider : existing?.provider,
	});
	if (!attrs) return null;
	if (hasRichEmbedCardMetadata(attrs)) return attrs;

	const resolved = await resolveMetadata(editor, url);
	attrs = normalizeRichEmbedCardAttributes({
		url,
		title: resolved?.title,
		description: resolved?.description,
		image: resolved?.image,
		provider: resolved?.provider,
	});
	return (
		attrs ?? {
			url,
			title: null,
			description: null,
			image: null,
			provider: null,
		}
	);
}

async function resolveMetadata(editor: Editor, url: string): Promise<RichEmbedCardMetadata | null> {
	const resolver = readRichCardMetadataResolver(editor);
	if (!resolver) return null;
	try {
		const value = await resolver({ url });
		return value
			? {
					title: normalizeRichCardTitle(value.title),
					description: normalizeRichCardDescription(value.description),
					image: normalizeRichCardImage(value.image),
					provider: normalizeRichCardProvider(value.provider),
				}
			: null;
	} catch {
		return null;
	}
}

function isRichEmbedCardElement(value: unknown): value is model.Element {
	return value instanceof model.Element && value.name === RICH_EMBED_CARD_MODEL;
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
		document.schema.checkChild(selected.parent, RICH_EMBED_CARD_MODEL)
	) {
		return writer.createPositionAfter(selected);
	}

	const position = selection.getFirstPosition();
	if (position) {
		const block = findAncestorBlock(position.parent);
		if (block?.parent && document.schema.checkChild(block.parent, RICH_EMBED_CARD_MODEL)) {
			return writer.createPositionAfter(block);
		}
	}

	const root = document.getRoot('main');
	return root && document.schema.checkChild(root, RICH_EMBED_CARD_MODEL)
		? writer.createPositionAt(root, 'end')
		: null;
}

function findAncestorBlock(element: model.Element | model.DocumentFragment): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = element;
	while (current instanceof model.Element) {
		if (current.name === RICH_EMBED_CARD_MODEL || current.name === 'paragraph' || /^heading/.test(current.name)) {
			return current;
		}
		current = current.parent;
	}
	return null;
}

export { RICH_EMBED_CARD_COMMAND };
