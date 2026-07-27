// SPDX-License-Identifier: MIT

export { WORD_COUNT_COMPONENT } from './constants.js';
export {
	default as WordCount,
	type WordCountConfig,
	type WordCountDefaultDisplay,
} from './wordcount.js';
export { default as WordCountView, type WordCountViewOptions } from './wordcountview.js';
export {
	collectWordCountText,
	countCharacters,
	countEditorWordsAndCharacters,
	countWords,
	countWordsAndCharacters,
	type WordCountStats,
	type WordCountTextSnapshot,
} from './wordcountutils.js';
