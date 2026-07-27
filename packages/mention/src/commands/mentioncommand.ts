// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { MENTION_ATTRIBUTE, MENTION_MODEL } from '../constants.js';
import { normalizeMentionItem } from '../mentionutils.js';
import type { MentionInsertOptions, MentionInsertResult, MentionItem, MentionMarker } from '../types.js';

export default class MentionCommand extends Command {
	constructor(private readonly _onInserted: (result: MentionInsertResult) => void) {
		super();
	}

	override execute(options: MentionInsertOptions): MentionInsertResult | null {
		const editor = this.editor;
		if (!editor) return null;

		const rawItem = mentionItemFromOptions(options);
		if (!rawItem) return null;
		const mention = normalizeMentionItem(rawItem, options.marker ?? rawItem.marker ?? '@');
		if (!mention) return null;
		const plainQueryText = normalizePlainQueryText(options.insertText ?? rawItem.insertText);

		let result: MentionInsertResult | null = null;
		editor.model.change(writer => {
			const replacementRange = resolveReplacementRange(editor.model.selection, options);
			if (!replacementRange) return;
			const insertionParent = replacementRange.start.parent;
			if (!(insertionParent instanceof model.Element)) return;
			const insertionOffset = replacementRange.start.offset;
			if (!editor.model.schema.checkChild(insertionParent, MENTION_MODEL)) return;

			if (!replacementRange.isCollapsed) {
				writer.remove(replacementRange);
			}

			const insertionPosition = model.Position.fromParentAndOffset(insertionParent, insertionOffset);
			if (plainQueryText) {
				writer.insertText(plainQueryText, {}, insertionParent, insertionOffset);
				writer.setSelection(insertionPosition.getShiftedBy(plainQueryText.length));
				return;
			}

			const mentionElement = writer.createElement(MENTION_MODEL, {
				[MENTION_ATTRIBUTE]: mention,
			});
			writer.insert(mentionElement, insertionPosition);
			const insertedRange = writer.createRangeOn(mentionElement);
			writer.setSelection(writer.createPositionAfter(mentionElement));
			result = { mention, range: insertedRange };
		});

		if (result) this._onInserted(result);
		return result;
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) return false;
		return editor.model.schema.checkChild(position.parent, MENTION_MODEL);
	}
}

function mentionItemFromOptions(options: MentionInsertOptions): MentionItem | null {
	if (options.item) return options.item;
	const mention = options.mention;
	if (typeof mention === 'string') return mentionItemFromString(mention, options.marker);
	if (mention && typeof mention === 'object' && !Array.isArray(mention)) return mention as MentionItem;
	return null;
}

function mentionItemFromString(value: string, marker: MentionMarker | undefined): MentionItem | null {
	const raw = value.trim();
	if (!raw) return null;
	const resolvedMarker = marker ?? inferMarker(raw);
	const name = resolvedMarker && raw.startsWith(resolvedMarker) ? raw.slice(resolvedMarker.length) : raw;
	return {
		id: raw,
		name,
		marker: resolvedMarker ?? '@',
	};
}

function inferMarker(value: string): MentionMarker | undefined {
	const first = value[0];
	return first && /[^\p{L}\p{N}_\s]/u.test(first) ? first : undefined;
}

function resolveReplacementRange(
	selection: model.DocumentSelection,
	options: MentionInsertOptions,
): model.Range | null {
	if (options.range) return options.range;
	const firstRange = selection.getFirstRange();
	if (!firstRange) return null;
	if (
		options.replaceFrom !== undefined &&
		options.replaceTo !== undefined &&
		firstRange.start.parent instanceof model.Element &&
		options.replaceTo >= options.replaceFrom
	) {
		const parent = firstRange.start.parent;
		const replaceTo = extendMentionQueryEnd(parent, options.replaceFrom, options.replaceTo);
		return new model.Range(
			model.Position.fromParentAndOffset(parent, options.replaceFrom),
			model.Position.fromParentAndOffset(parent, replaceTo),
		);
	}
	return firstRange;
}

function normalizePlainQueryText(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const normalized = value.replace(/[\u0000-\u001f\u007f]/gu, '');
	return normalized.length > 0 ? normalized : null;
}

function extendMentionQueryEnd(parent: model.Element, replaceFrom: number, replaceTo: number): number {
	const marker = charAtModelOffset(parent, replaceFrom);
	let offset = replaceTo;
	while (offset < parent.maxOffset) {
		const char = charAtModelOffset(parent, offset);
		if (!char || !isMentionQueryContinuation(char, marker)) break;
		offset += 1;
	}
	return offset;
}

function charAtModelOffset(parent: model.Element, offset: number): string | null {
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const start = child.startOffset ?? 0;
		const end = start + child.data.length;
		if (offset >= start && offset < end) return child.data[offset - start] ?? null;
	}
	return null;
}

function isMentionQueryContinuation(char: string, marker: string | null): boolean {
	if (/\s/u.test(char)) return false;
	if (char === marker) return true;
	return char !== '@' && char !== '#';
}
