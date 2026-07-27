// SPDX-License-Identifier: MIT

export const SPECIAL_CHARACTERS_COMMAND = 'specialCharacters';

export interface SpecialCharacterSet {
	readonly id: string;
	readonly title: string;
	readonly characters: readonly string[];
}

export const DEFAULT_SPECIAL_CHARACTER_SETS: readonly SpecialCharacterSet[] = Object.freeze([
	{
		id: 'currency',
		title: 'Currency',
		characters: ['€', '£', '¥', '¢', '₩', '₹', '₽', '$'],
	},
	{
		id: 'math',
		title: 'Math',
		characters: ['±', '×', '÷', '≠', '≤', '≥', '∞', '√', 'π', '≈'],
	},
	{
		id: 'arrows',
		title: 'Arrows',
		characters: ['←', '→', '↑', '↓', '↔', '⇒', '⇐', '⇔', '↕'],
	},
	{
		id: 'latin',
		title: 'Latin',
		characters: ['á', 'é', 'í', 'ó', 'ú', 'ä', 'ö', 'ü', 'ñ', 'ç', 'ß', 'ø', 'å'],
	},
	{
		id: 'mathematical',
		title: 'Mathematical',
		characters: ['∀', '∃', '∈', '∉', '⊂', '⊃', '∪', '∩', '∅', '∑', '∫'],
	},
	{
		id: 'text',
		title: 'Text',
		characters: ['©', '®', '™', '‰', '‱', '·', '…', '–', '—', '‘', '’', '“', '”', '§', '¶', '•'],
	},
]);
