// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { insertTextAtSelection } from '@editor-clone/typing';
import {
	EMOJI_IMAGE_ALT,
	EMOJI_IMAGE_HEIGHT,
	EMOJI_IMAGE_ID,
	EMOJI_IMAGE_MODEL,
	EMOJI_IMAGE_SRC,
	EMOJI_IMAGE_WIDTH,
} from './constants.js';
import { isEmojiCharacter, normalizeEmojiEntry, type EmojiEntry } from './emojidata.js';

export interface EmojiCommandExecuteOptions {
	readonly emoji?: string;
	readonly entry?: EmojiEntry;
	readonly replaceFrom?: number;
	readonly replaceTo?: number;
}

/** Inserts an emoji at the current selection, optionally replacing a typed `:query`. */
export default class EmojiCommand extends Command {
	override execute(options: EmojiCommandExecuteOptions = {}): void {
		const editor = this.editor;
		if (!editor) return;
		const entry = options.entry === undefined ? null : normalizeEmojiEntry(options.entry);
		const emoji = entry?.native ?? options.emoji;
		const imageEntry = entry?.imageUrl ? entry : null;
		if (!imageEntry && (!emoji || !isEmojiCharacter(emoji))) return;

		editor.model.change(writer => {
			const selection = editor.model.selection;
			const position = selection.getFirstPosition();
			const parent = position?.parent;
			if (!(parent instanceof model.Element)) return;

			const replacement = resolveReplacementRange(selection, parent, options);
			if (replacement && !replacement.isCollapsed) {
				writer.remove(replacement);
				writer.setSelection(replacement.start);
			}

			if (!imageEntry) {
				insertTextAtSelection(writer, editor.model.selection, emoji!);
				return;
			}
			const insertionPosition = editor.model.selection.getFirstPosition();
			if (!insertionPosition || !(insertionPosition.parent instanceof model.Element)) return;
			if (!editor.model.schema.checkChild(insertionPosition.parent, EMOJI_IMAGE_MODEL)) return;
			const image = writer.createElement(EMOJI_IMAGE_MODEL, {
				[EMOJI_IMAGE_ID]: imageEntry.id,
				[EMOJI_IMAGE_SRC]: imageEntry.imageUrl,
				[EMOJI_IMAGE_ALT]: imageEntry.alt ?? imageEntry.name,
				[EMOJI_IMAGE_WIDTH]: imageEntry.width ?? 24,
				[EMOJI_IMAGE_HEIGHT]: imageEntry.height ?? 24,
			});
			writer.insert(image, insertionPosition);
			writer.setSelection(writer.createPositionAfter(image));
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		return (
			editor.model.schema.checkChild(position.parent, '$text') ||
			editor.model.schema.checkChild(position.parent, EMOJI_IMAGE_MODEL)
		);
	}
}

function resolveReplacementRange(
	selection: model.DocumentSelection,
	parent: model.Element,
	options: EmojiCommandExecuteOptions,
): model.Range | null {
	if (
		options.replaceFrom !== undefined &&
		options.replaceTo !== undefined &&
		options.replaceFrom >= 0 &&
		options.replaceTo >= options.replaceFrom &&
		options.replaceTo <= parent.maxOffset
	) {
		return new model.Range(
			model.Position.fromParentAndOffset(parent, options.replaceFrom),
			model.Position.fromParentAndOffset(parent, options.replaceTo),
		);
	}
	return selection.getFirstRange();
}
