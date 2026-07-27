// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';

interface IndexedCharacter {
	readonly value: string;
	readonly start: model.Position;
	readonly end: model.Position;
}

export function findReviewRangeByQuote(editor: Editor, quote: string): model.Range | null {
	const root = editor.model.getRoot('main');
	if (!root) return null;
	const characters = collectTextCharacters(root);
	if (characters.length === 0) return null;
	const text = characters.map(character => character.value).join('');
	const exactIndex = text.indexOf(quote);
	if (exactIndex !== -1) return rangeFromCharacterOffsets(characters, exactIndex, exactIndex + quote.length);
	const normalized = buildWhitespaceNormalizedIndex(text);
	const normalizedQuote = normalizeWhitespace(quote);
	const normalizedIndex = normalized.text.indexOf(normalizedQuote);
	if (normalizedIndex === -1) return null;
	return rangeFromCharacterOffsets(
		characters,
		normalized.sourceOffsets[normalizedIndex]!,
		normalized.sourceOffsets[normalizedIndex + normalizedQuote.length - 1]! + 1,
	);
}

function collectTextCharacters(root: model.Element): IndexedCharacter[] {
	const out: IndexedCharacter[] = [];
	for (const step of model.Range.createIn(root).getWalker({ singleCharacters: true })) {
		if (step.type !== 'text') continue;
		out.push({ value: step.item.data, start: step.previousPosition, end: step.nextPosition });
	}
	return out;
}

function rangeFromCharacterOffsets(
	characters: readonly IndexedCharacter[],
	startOffset: number,
	endOffset: number,
): model.Range | null {
	if (startOffset < 0 || endOffset <= startOffset || endOffset > characters.length) return null;
	const start = characters[startOffset]?.start;
	const end = characters[endOffset - 1]?.end;
	return start && end ? new model.Range(start, end) : null;
}

function normalizeWhitespace(text: string): string {
	return buildWhitespaceNormalizedIndex(text).text;
}

function buildWhitespaceNormalizedIndex(text: string): {
	readonly text: string;
	readonly sourceOffsets: readonly number[];
} {
	let out = '';
	const sourceOffsets: number[] = [];
	let inWhitespace = false;
	for (let i = 0; i < text.length; i++) {
		const char = text[i]!;
		if (/\s/u.test(char)) {
			if (inWhitespace) continue;
			out += ' ';
			sourceOffsets.push(i);
			inWhitespace = true;
			continue;
		}
		out += char;
		sourceOffsets.push(i);
		inWhitespace = false;
	}
	return { text: out.trim(), sourceOffsets: trimOffsetMap(out, sourceOffsets) };
}

function trimOffsetMap(text: string, sourceOffsets: readonly number[]): readonly number[] {
	const leading = text.length - text.trimStart().length;
	const trailing = text.trimEnd().length;
	return sourceOffsets.slice(leading, trailing);
}
