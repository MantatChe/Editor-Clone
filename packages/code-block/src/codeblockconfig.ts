// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { DEFAULT_CODE_BLOCK_LANGUAGE } from './constants.js';

export interface CodeBlockLanguageOption {
	readonly language: string;
	readonly label: string;
}

export function readCodeBlockWrapText(editor: Editor): boolean {
	const raw = editor.config.get('codeBlock.wrapText');
	return raw !== false;
}

export const DEFAULT_CODE_BLOCK_LANGUAGES: readonly CodeBlockLanguageOption[] = Object.freeze([
	{ language: DEFAULT_CODE_BLOCK_LANGUAGE, label: 'Plain text' },
	{ language: 'javascript', label: 'JavaScript' },
	{ language: 'typescript', label: 'TypeScript' },
	{ language: 'html', label: 'HTML' },
	{ language: 'xml', label: 'XML' },
	{ language: 'css', label: 'CSS' },
	{ language: 'json', label: 'JSON' },
	{ language: 'bash', label: 'Bash' },
	{ language: 'python', label: 'Python' },
	{ language: 'go', label: 'Go' },
]);

const LANGUAGE_RE = /^[a-z0-9][a-z0-9_+-]{0,63}$/i;

export function readCodeBlockLanguages(editor: Editor): CodeBlockLanguageOption[] {
	const raw = editor.config.get('codeBlock.languages');
	const source = Array.isArray(raw) ? raw : DEFAULT_CODE_BLOCK_LANGUAGES;
	const out: CodeBlockLanguageOption[] = [];
	const seen = new Set<string>();

	for (const item of source) {
		const option = normalizeLanguageOption(item);
		if (!option || seen.has(option.language)) continue;
		seen.add(option.language);
		out.push(option);
	}

	if (!seen.has(DEFAULT_CODE_BLOCK_LANGUAGE)) {
		out.unshift({ language: DEFAULT_CODE_BLOCK_LANGUAGE, label: 'Plain text' });
	}

	return out;
}

export function normalizeCodeBlockLanguage(value: unknown): string {
	if (typeof value !== 'string') return DEFAULT_CODE_BLOCK_LANGUAGE;
	const trimmed = value.trim().toLowerCase();
	return LANGUAGE_RE.test(trimmed) ? trimmed : DEFAULT_CODE_BLOCK_LANGUAGE;
}

export function readLanguageFromClass(className: unknown): string {
	if (typeof className !== 'string') return DEFAULT_CODE_BLOCK_LANGUAGE;
	for (const token of className.split(/\s+/)) {
		const match = /^language-(.+)$/i.exec(token);
		if (match) return normalizeCodeBlockLanguage(match[1]);
	}
	return DEFAULT_CODE_BLOCK_LANGUAGE;
}

function normalizeLanguageOption(raw: unknown): CodeBlockLanguageOption | null {
	if (typeof raw === 'string') {
		const language = normalizeCodeBlockLanguage(raw);
		return { language, label: languageLabel(language) };
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
	const record = raw as Record<string, unknown>;
	const language = normalizeCodeBlockLanguage(record.language ?? record.value);
	const label =
		typeof record.label === 'string' && record.label.trim()
			? record.label.trim()
			: typeof record.title === 'string' && record.title.trim()
				? record.title.trim()
				: languageLabel(language);
	return { language, label };
}

function languageLabel(language: string): string {
	if (language === DEFAULT_CODE_BLOCK_LANGUAGE) return 'Plain text';
	const known: Record<string, string> = {
		javascript: 'JavaScript',
		typescript: 'TypeScript',
		html: 'HTML',
		xml: 'XML',
		css: 'CSS',
		json: 'JSON',
		bash: 'Bash',
		python: 'Python',
		go: 'Go',
	};
	return known[language] ?? language;
}
