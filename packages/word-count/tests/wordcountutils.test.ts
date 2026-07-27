// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { countCharacters, countWords, countWordsAndCharacters } from '../src/index.js';

describe('word count Unicode utilities', () => {
	it('counts words with Unicode letters and punctuation-aware fallback semantics', () => {
		expect(countWords("Hello café editor's test", 'en')).toBe(4);
	});

	it('row 11572 / reference-editor#11902: counts symbol-only non-space sequences as words', () => {
		expect(countWords('$&& abc', 'en')).toBe(2);
		expect(countWords('***', 'en')).toBe(1);
		expect(countWords('alpha $&& beta', 'en')).toBe(3);
	});

	it('reverse row 29920 / tinymce#10226: keeps punctuation inside a contiguous non-space word', () => {
		expect(countWords('this[is[an[example[of[the[word[count[increasing', 'en')).toBe(1);
		expect(countWords('alpha[beta gamma(delta) delta{epsilon}', 'en')).toBe(3);
	});

	it('row 14287 / reference-editor#16090: treats URLs and words with repeated symbols as one word token', () => {
		expect(countWords('https://google.com', 'en')).toBe(1);
		expect(countWords('foo//bar', 'en')).toBe(1);
		expect(countWords('foo@@bar', 'en')).toBe(1);
		expect(countWords('Visit https://google.com now', 'en')).toBe(3);
	});

	it('counts user-visible grapheme clusters, including spaces but not control-only clusters', () => {
		expect(countCharacters('Hi 👩‍💻\n', 'en')).toBe(4);
	});

	it('returns combined word and character stats', () => {
		expect(countWordsAndCharacters('Hello café 👩‍💻', 'en')).toEqual({ words: 2, characters: 12, paragraphs: 1 });
	});

	it('segments mixed CJK, numeric, and Latin text as word-like units', () => {
		expect(countWords('你好世界 東京2026 café', 'zh')).toBe(8);
		expect(countCharacters('你好世界', 'zh')).toBe(4);
	});

	it('row 12918 / reference-editor#13948: counts CJK-language words as user-visible characters', () => {
		expect(countWords('你好世界', 'zh')).toBe(countCharacters('你好世界', 'zh'));
		expect(countWords('こんにちは世界', 'ja')).toBe(countCharacters('こんにちは世界', 'ja'));
		expect(countWords('안녕하세요', 'ko')).toBe(countCharacters('안녕하세요', 'ko'));
	});
});
