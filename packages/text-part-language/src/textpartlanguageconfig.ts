// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_TEXT_PART_LANGUAGE_VALUE } from './constants.js';

export type TextPartDirection = 'ltr' | 'rtl';

export interface TextPartLanguageOption {
	readonly language: string;
	readonly title: string;
	readonly dir?: TextPartDirection;
}

export interface RawTextPartLanguageOption {
	readonly language?: unknown;
	readonly lang?: unknown;
	readonly title?: unknown;
	readonly label?: unknown;
	readonly dir?: unknown;
}

export const DEFAULT_TEXT_PART_LANGUAGE_OPTIONS: readonly TextPartLanguageOption[] = Object.freeze([
	Object.freeze({ language: 'en', title: 'English', dir: 'ltr' }),
	Object.freeze({ language: 'zh-Hans', title: 'Chinese (Simplified)', dir: 'ltr' }),
	Object.freeze({ language: 'zh-Hant', title: 'Chinese (Traditional)', dir: 'ltr' }),
	Object.freeze({ language: 'es', title: 'Spanish', dir: 'ltr' }),
	Object.freeze({ language: 'fr', title: 'French', dir: 'ltr' }),
	Object.freeze({ language: 'de', title: 'German', dir: 'ltr' }),
	Object.freeze({ language: 'ja', title: 'Japanese', dir: 'ltr' }),
	Object.freeze({ language: 'ko', title: 'Korean', dir: 'ltr' }),
	Object.freeze({ language: 'ar', title: 'Arabic', dir: 'rtl' }),
	Object.freeze({ language: 'he', title: 'Hebrew', dir: 'rtl' }),
]);

const LANGUAGE_TAG_RE = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8}){0,8}$|^x(?:-[A-Za-z0-9]{1,8})+$/;
const RTL_PRIMARY_SUBTAGS = new Set(['ar', 'dv', 'fa', 'he', 'iw', 'ks', 'ku', 'ps', 'sd', 'ug', 'ur', 'yi']);

export function readTextPartLanguageOptions(editor: Editor): TextPartLanguageOption[] {
	const raw = editor.config.get('textPartLanguage.options');
	const source = Array.isArray(raw) ? raw : DEFAULT_TEXT_PART_LANGUAGE_OPTIONS;
	return normalizeTextPartLanguageOptions(source);
}

export function normalizeTextPartLanguageOptions(source: readonly unknown[]): TextPartLanguageOption[] {
	const out: TextPartLanguageOption[] = [];
	const seen = new Set<string>();

	for (const item of source) {
		const option = normalizeTextPartLanguageOption(item);
		if (!option || seen.has(option.language)) continue;
		seen.add(option.language);
		out.push(option);
	}

	return out;
}

export function normalizeTextPartLanguage(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed === DEFAULT_TEXT_PART_LANGUAGE_VALUE) return null;
	if (trimmed.length > 80 || !LANGUAGE_TAG_RE.test(trimmed)) return null;
	return canonicalizeLanguageTag(trimmed);
}

export function normalizeTextPartDirection(value: unknown, language?: string | null): TextPartDirection | null {
	if (value === 'ltr' || value === 'rtl') return value;
	if (value === 'auto' || value === undefined || value === null || value === '') {
		return language ? inferTextPartDirection(language) : null;
	}
	return null;
}

export function normalizeTextPartLanguageCommandValue(
	value: unknown,
	options: readonly TextPartLanguageOption[],
): TextPartLanguageOption | null {
	const language = normalizeTextPartLanguage(value);
	if (!language) return null;
	const option = options.find(entry => entry.language === language);
	return option ?? { language, title: languageToTitle(language), dir: inferTextPartDirection(language) };
}

export function inferTextPartDirection(language: string): TextPartDirection {
	const primary = language.split('-')[0]?.toLowerCase() ?? '';
	return RTL_PRIMARY_SUBTAGS.has(primary) ? 'rtl' : 'ltr';
}

function normalizeTextPartLanguageOption(raw: unknown): TextPartLanguageOption | null {
	if (typeof raw === 'string') {
		const language = normalizeTextPartLanguage(raw);
		return language ? { language, title: languageToTitle(language), dir: inferTextPartDirection(language) } : null;
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as RawTextPartLanguageOption;
	const language = normalizeTextPartLanguage(record.language ?? record.lang);
	if (!language) return null;
	const title =
		typeof record.title === 'string' && record.title.trim()
			? record.title.trim()
			: typeof record.label === 'string' && record.label.trim()
				? record.label.trim()
				: languageToTitle(language);
	const dir = normalizeTextPartDirection(record.dir, language) ?? inferTextPartDirection(language);
	return { language, title, dir };
}

function canonicalizeLanguageTag(language: string): string {
	return language
		.split('-')
		.map((part, index) => {
			if (index === 0) return part.toLowerCase();
			if (part.length === 2 || part.length === 3) return part.toUpperCase();
			if (part.length === 4 && /^[A-Za-z]+$/.test(part))
				return part[0]!.toUpperCase() + part.slice(1).toLowerCase();
			return part.toLowerCase();
		})
		.join('-');
}

function languageToTitle(language: string): string {
	return language;
}
