// SPDX-License-Identifier: MIT

/**
 * Syntax tokenization bridge.
 *
 * Re-exports from the built-in highlight engine and styles so that
 * `codeblockediting.ts` can import from this module without changes.
 *
 * Previously this module used Prism.js; now it delegates to the
 * zero-dependency `highlightengine.ts`.
 */

import { tokenize, type HighlightToken, type HighlightTokenKind } from '../highlightengine.js';
import { HIGHLIGHT_COLORS, HIGHLIGHT_TOKEN_KINDS } from '../highlightstyles.js';
import { DEFAULT_CODE_BLOCK_LANGUAGE } from '../constants.js';

// ── Re-export types under the original names ─────────────────────────

export type CodeSyntaxTokenKind = HighlightTokenKind;
export type CodeSyntaxToken = HighlightToken;

export { HIGHLIGHT_TOKEN_KINDS as CODE_SYNTAX_TOKEN_KINDS };
export { HIGHLIGHT_COLORS as CODE_SYNTAX_TOKEN_COLORS };

// ── Public API ────────────────────────────────────────────────────────

/**
 * Tokenize `text` for syntax highlighting using the built-in engine.
 *
 * @param language - Language identifier (e.g. 'javascript', 'python').
 * @param text     - Source text to tokenize.
 * @returns        - Array of tokens with `kind`, `start`, `end`.
 */
export function tokenizeCodeSyntax(language: string, text: string): CodeSyntaxToken[] {
	if (!text) return [];
	const normalized = language.trim().toLowerCase();
	if (!normalized || normalized === DEFAULT_CODE_BLOCK_LANGUAGE || normalized === 'text') return [];
	const resolved = LANGUAGE_ALIASES[normalized] ?? normalized;
	return tokenize(resolved, text);
}

// ── Language alias resolution ─────────────────────────────────────────

/**
 * Alias map: maps author-facing identifiers to canonical language keys
 * used by the built-in highlight engine.
 */
const LANGUAGE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
	javascript: 'javascript',
	js: 'javascript',
	typescript: 'typescript',
	ts: 'typescript',
	html: 'markup',
	markup: 'markup',
	xml: 'markup',
	css: 'css',
	json: 'json',
	bash: 'bash',
	shell: 'bash',
	sh: 'bash',
	python: 'python',
	py: 'python',
});

/**
 * Resolve a language identifier to its canonical highlight engine name.
 * Returns `null` for plaintext, unsupported, or empty inputs.
 *
 * This replaces the old `resolvePrismLanguage` with the same contract.
 */
export function resolveHighlightLanguage(language: string): string | null {
	const normalized = language.trim().toLowerCase();
	if (!normalized || normalized === DEFAULT_CODE_BLOCK_LANGUAGE || normalized === 'text') return null;
	return LANGUAGE_ALIASES[normalized] ?? null;
}
