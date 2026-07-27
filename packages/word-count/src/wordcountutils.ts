// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';

export interface WordCountStats {
	readonly words: number;
	readonly characters: number;
	readonly paragraphs: number;
}

export interface WordCountTextSnapshot {
	/** Text used for word segmentation. Includes synthetic boundaries between model containers. */
	readonly wordText: string;
	/** Text used for character segmentation. Contains only user-authored model text. */
	readonly characterText: string;
}

interface SegmentLike {
	readonly segment: string;
	readonly isWordLike?: boolean;
}

interface SegmenterLike {
	segment(input: string): Iterable<SegmentLike>;
}

interface SegmenterConstructorLike {
	new (locale: string | undefined, options: { granularity: 'word' | 'grapheme' }): SegmenterLike;
}

const WORD_FALLBACK_REGEXP = /[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu;
const NON_SPACE_TOKEN_REGEXP = /\S+/gu;
const WORDLIKE_TOKEN_REGEXP = /[\p{L}\p{N}]/u;
const COUNTABLE_SYMBOL_TOKEN_REGEXP = /[\p{P}\p{S}]/u;
const COUNTABLE_SYMBOL_TOKEN_GLOBAL_REGEXP = /[\p{P}\p{S}]/gu;
const PICTOGRAPHIC_SYMBOL_REGEXP = /\p{Extended_Pictographic}/u;
const CONTROL_CLUSTER_REGEXP = /^[\u0000-\u001f\u007f]+$/u;
const CJK_WORD_UNIT_REGEXP =
	/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3001-\u303f\uff66-\uff9f]/u;

/** Count words and user-visible grapheme clusters in arbitrary text. */
export function countWordsAndCharacters(text: string, locale = 'en'): WordCountStats {
	return {
		words: countWords(text, locale),
		characters: countCharacters(text, locale),
		paragraphs: text.trim() ? 1 : 0,
	};
}

/** Count word-like Unicode segments, falling back to a Unicode letter/number matcher. */
export function countWords(text: string, locale = 'en'): number {
	const segmenter = createSegmenter(locale, 'word');
	const cjkAwareCount = countCjkAwareWords(text, locale);
	const symbolTokenCount = countStandaloneSymbolTokens(text);
	const wordText = normalizeIntraWordPunctuation(text);
	if (!segmenter)
		return Math.max([...wordText.matchAll(WORD_FALLBACK_REGEXP)].length + symbolTokenCount, cjkAwareCount);

	let count = 0;
	for (const segment of segmenter.segment(wordText)) {
		if (segment.isWordLike) count += 1;
	}
	return Math.max(count + symbolTokenCount, cjkAwareCount);
}

/** Count grapheme clusters while ignoring non-rendered control-only clusters. */
export function countCharacters(text: string, locale = 'en'): number {
	const segmenter = createSegmenter(locale, 'grapheme');
	if (!segmenter) return Array.from(text).filter(segment => !CONTROL_CLUSTER_REGEXP.test(segment)).length;

	let count = 0;
	for (const segment of segmenter.segment(text)) {
		if (!CONTROL_CLUSTER_REGEXP.test(segment.segment)) count += 1;
	}
	return count;
}

/** Collect text from a model root for word-counting. */
export function collectWordCountText(
	root: model.Element | model.DocumentFragment | null,
	schema?: model.Schema,
): WordCountTextSnapshot {
	if (!root) return { wordText: '', characterText: '' };

	const state = { wordText: '', characterText: '' };
	walkChildren(root, schema, state);
	return {
		wordText: state.wordText.trim(),
		characterText: state.characterText,
	};
}

/** Count the current editor document's main root. */
export function countEditorWordsAndCharacters(editor: Editor): WordCountStats {
	const root = editor.model.getRoot('main');
	const snapshot = collectWordCountText(root, editor.model.schema);
	const locale = editor.locale.contentLanguage;
	const countEnterAs = normalizeCountEnterAs(editor.config.get('wordCount.countEnterAs'));
	const enterCharacters = countRootBlockBoundaries(root, editor.model.schema) * countEnterAs;
	return {
		words: countWords(snapshot.wordText, locale),
		characters: countCharacters(snapshot.characterText, locale) + enterCharacters,
		paragraphs: countParagraphElements(root),
	};
}

function createSegmenter(locale: string | undefined, granularity: 'word' | 'grapheme'): SegmenterLike | null {
	const Segmenter = (Intl as unknown as { Segmenter?: SegmenterConstructorLike }).Segmenter;
	if (!Segmenter) return null;
	try {
		return new Segmenter(locale, { granularity });
	} catch {
		return new Segmenter(undefined, { granularity });
	}
}

function countStandaloneSymbolTokens(text: string): number {
	let count = 0;
	for (const match of text.matchAll(NON_SPACE_TOKEN_REGEXP)) {
		const token = match[0];
		if (WORDLIKE_TOKEN_REGEXP.test(token)) continue;
		if (PICTOGRAPHIC_SYMBOL_REGEXP.test(token)) continue;
		if (!COUNTABLE_SYMBOL_TOKEN_REGEXP.test(token)) continue;
		count += 1;
	}
	return count;
}

function normalizeIntraWordPunctuation(text: string): string {
	return text.replace(NON_SPACE_TOKEN_REGEXP, token => {
		if (!WORDLIKE_TOKEN_REGEXP.test(token)) return token;
		if (!COUNTABLE_SYMBOL_TOKEN_REGEXP.test(token)) return token;
		return token.replace(COUNTABLE_SYMBOL_TOKEN_GLOBAL_REGEXP, '');
	});
}

function countCjkAwareWords(text: string, locale: string | undefined): number {
	if (!CJK_WORD_UNIT_REGEXP.test(text)) return 0;

	const segments = graphemeSegments(text, locale);
	let cjkUnits = 0;
	let nonCjkText = '';

	for (let i = 0; i < segments.length; i++) {
		const segment = segments[i]!;
		if (isCjkWordUnit(segment)) {
			cjkUnits += 1;
			nonCjkText += ' ';
			continue;
		}

		if (/^\s+$/u.test(segment)) {
			nonCjkText += segment;
			continue;
		}

		nonCjkText += segment;
	}

	if (cjkUnits === 0) return 0;
	return cjkUnits + [...nonCjkText.matchAll(WORD_FALLBACK_REGEXP)].length;
}

function graphemeSegments(text: string, locale: string | undefined): string[] {
	const segmenter = createSegmenter(locale, 'grapheme');
	if (!segmenter) return Array.from(text);
	return [...segmenter.segment(text)].map(segment => segment.segment);
}

function isCjkWordUnit(segment: string): boolean {
	return CJK_WORD_UNIT_REGEXP.test(segment);
}

function walkChildren(
	parent: model.Element | model.DocumentFragment,
	schema: model.Schema | undefined,
	state: { wordText: string; characterText: string },
): void {
	for (const child of parent.getChildren()) {
		if (child instanceof model.Text) {
			state.wordText += child.data;
			state.characterText += child.data;
			continue;
		}

		if (child instanceof model.Element) {
			const boundary = shouldInsertBoundary(child, schema);
			if (boundary) appendWordBoundary(state);
			walkChildren(child, schema, state);
			if (boundary) appendWordBoundary(state);
		}
	}
}

function shouldInsertBoundary(element: model.Element, schema: model.Schema | undefined): boolean {
	if (!schema) return true;
	if (schema.isInline(element) && !schema.isObject(element)) return false;
	return true;
}

function appendWordBoundary(state: { wordText: string }): void {
	if (state.wordText.length === 0 || /\s$/u.test(state.wordText)) return;
	state.wordText += ' ';
}

function normalizeCountEnterAs(raw: unknown): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
	if (raw <= 0) return 0;
	return Math.floor(raw);
}

function countRootBlockBoundaries(
	root: model.Element | model.DocumentFragment | null,
	schema: model.Schema | undefined,
): number {
	if (!root) return 0;
	let blocks = 0;
	for (const child of root.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (schema && !schema.isBlock(child)) continue;
		blocks += 1;
	}
	return Math.max(0, blocks - 1);
}

function countParagraphElements(root: model.Element | model.DocumentFragment | null): number {
	if (!root) return 0;
	let paragraphs = 0;
	for (const child of root.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (child.name === 'paragraph') paragraphs += 1;
		paragraphs += countParagraphElements(child);
	}
	return paragraphs;
}
