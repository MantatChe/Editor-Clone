// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_SPECIAL_CHARACTER_SETS, type SpecialCharacterSet } from './charactersets.js';

export interface SpecialCharactersConfig {
	readonly enabled?: boolean;
	readonly sets?: readonly SpecialCharacterSet[];
	readonly buttonLabel?: string;
	readonly showIcon?: boolean;
}

export function readSpecialCharacterSets(config: unknown): readonly SpecialCharacterSet[] {
	if (!config || typeof config !== 'object' || Array.isArray(config)) {
		return withAllCategory(DEFAULT_SPECIAL_CHARACTER_SETS);
	}

	const record = config as SpecialCharactersConfig;
	const source = Array.isArray(record.sets) ? record.sets : DEFAULT_SPECIAL_CHARACTER_SETS;
	const out: SpecialCharacterSet[] = [];
	const seen = new Set<string>();

	for (const item of source) {
		if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
		const raw = item as SpecialCharacterSet;
		const id = typeof raw.id === 'string' ? raw.id.trim() : '';
		const title = typeof raw.title === 'string' ? raw.title.trim() : '';
		if (!id || !title || seen.has(id)) continue;
		const characters = Array.isArray(raw.characters)
			? raw.characters.filter((value): value is string => typeof value === 'string' && value.length > 0)
			: [];
		if (characters.length === 0) continue;
		seen.add(id);
		out.push({ id, title, characters });
	}

	const sets = out.length > 0 ? out : [...DEFAULT_SPECIAL_CHARACTER_SETS];
	return withAllCategory(sets);
}

export function isSpecialCharactersEnabled(config: unknown): boolean {
	if (!config || typeof config !== 'object' || Array.isArray(config)) return true;
	return (config as SpecialCharactersConfig).enabled !== false;
}

export function readSpecialCharactersConfig(editor: Editor): {
	readonly enabled: boolean;
	readonly sets: readonly SpecialCharacterSet[];
	readonly buttonLabel: string;
	readonly showIcon: boolean;
} {
	const config = editor.config.get('specialCharacters');
	const record =
		config && typeof config === 'object' && !Array.isArray(config)
			? (config as SpecialCharactersConfig)
			: {};
	const buttonLabel =
		typeof record.buttonLabel === 'string' && record.buttonLabel.trim()
			? record.buttonLabel.trim()
			: 'Special characters';
	return {
		enabled: isSpecialCharactersEnabled(config),
		sets: readSpecialCharacterSets(config),
		buttonLabel,
		showIcon: record.showIcon !== false,
	};
}

function withAllCategory(sets: readonly SpecialCharacterSet[]): readonly SpecialCharacterSet[] {
	const concreteSets = sets.filter(set => set.id !== 'all');
	const characters = [...new Set(concreteSets.flatMap(set => set.characters))];
	if (characters.length === 0) return concreteSets;
	return [
		{
			id: 'all',
			title: 'All',
			characters,
		},
		...concreteSets,
	];
}
