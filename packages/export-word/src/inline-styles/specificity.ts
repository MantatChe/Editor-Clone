// SPDX-License-Identifier: MIT

export interface SelectorSpecificity {
	readonly inline: number;
	readonly ids: number;
	readonly classes: number;
	readonly elements: number;
}

export const INLINE_STYLE_SPECIFICITY: SelectorSpecificity = { inline: 1, ids: 0, classes: 0, elements: 0 };

export function calculateSelectorSpecificity(selector: string): SelectorSpecificity {
	const withoutStrings = selector.replace(/"(?:\\.|[^"])*"|'(?:\\.|[^'])*'/gu, '');
	const ids = countMatches(withoutStrings, /#[\w-]+/gu);
	const classes =
		countMatches(withoutStrings, /\.[\w-]+/gu) +
		countMatches(withoutStrings, /\[[^\]]+\]/gu) +
		countMatches(withoutStrings, /:(?!:)[\w-]+(?:\([^)]*\))?/gu);
	const elements = countElements(withoutStrings);
	return { inline: 0, ids, classes, elements };
}

export function compareSpecificity(left: SelectorSpecificity, right: SelectorSpecificity): number {
	return (
		left.inline - right.inline ||
		left.ids - right.ids ||
		left.classes - right.classes ||
		left.elements - right.elements
	);
}

function countMatches(value: string, pattern: RegExp): number {
	return [...value.matchAll(pattern)].length;
}

function countElements(selector: string): number {
	const simplified = selector
		.replace(/#[\w-]+/gu, ' ')
		.replace(/\.[\w-]+/gu, ' ')
		.replace(/\[[^\]]+\]/gu, ' ')
		.replace(/:{1,2}[\w-]+(?:\([^)]*\))?/gu, ' ')
		.replace(/[>+~*,()]/gu, ' ');
	return simplified
		.split(/\s+/u)
		.map(part => part.trim())
		.filter(part => /^[A-Za-z][\w-]*$/u.test(part)).length;
}
