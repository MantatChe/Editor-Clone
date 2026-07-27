// SPDX-License-Identifier: MIT

/**
 * VS Code-inspired dark theme CSS for code block syntax highlighting.
 *
 * Provides two integration mechanisms:
 * 1. CSS Custom Highlight API (via `::highlight()` pseudo-element) -- used
 *    by the editing pipeline for live in-editor coloring.
 * 2. `<span>` class-based coloring (`.editor-code-keyword`, etc.) -- can be
 *    used in data output or environments without Custom Highlight support.
 *
 * Both share the same color palette.
 */

import type { HighlightTokenKind } from './highlightengine.js';

// ── Color palette (VS Code "Night Owl"-inspired dark theme) ───────────

export const HIGHLIGHT_COLORS: Readonly<Record<HighlightTokenKind, string>> = Object.freeze({
	keyword:  '#c792ea',
	string:   '#c3e88d',
	comment:  '#697386',
	number:   '#f78c6c',
	literal:  '#ffcb6b',
	function: '#82aaff',
	property: '#80cbc4',
});

// ── Token kind list (for iteration) ───────────────────────────────────

export const HIGHLIGHT_TOKEN_KINDS: readonly HighlightTokenKind[] = Object.freeze([
	'keyword',
	'string',
	'comment',
	'number',
	'literal',
	'function',
	'property',
] satisfies HighlightTokenKind[]);

// ── Span class names ──────────────────────────────────────────────────

/** Maps each token kind to the CSS class used on `<span>` wrappers. */
export const HIGHLIGHT_CLASS_MAP: Readonly<Record<HighlightTokenKind, string>> = Object.freeze({
	keyword:  'editor-code-keyword',
	string:   'editor-code-string',
	comment:  'editor-code-comment',
	number:   'editor-code-number',
	literal:  'editor-code-literal',
	function: 'editor-code-function',
	property: 'editor-code-property',
});

// ── CSS text ──────────────────────────────────────────────────────────

/**
 * Returns the full CSS text for span-based syntax highlighting classes.
 *
 * Can be injected into a `<style>` tag or used in a stylesheet.
 *
 * Includes:
 * - Base `.editor-code-block` styling (dark background, mono font)
 * - Token color classes (`.editor-code-keyword`, `.editor-code-string`, etc.)
 * - Italic style for comments
 */
export function getHighlightStyleSheet(): string {
	const tokenRules = HIGHLIGHT_TOKEN_KINDS.map(kind => {
		const cls = HIGHLIGHT_CLASS_MAP[kind];
		const color = HIGHLIGHT_COLORS[kind];
		const extra = kind === 'comment' ? ' font-style: italic;' : '';
		return `.${cls} { color: var(--editor-code-token-${kind}, ${color});${extra} }`;
	}).join('\n');

	return `/* editor-clone code block syntax highlighting (dark theme) */
.editor-code-block {
  background: var(--editor-code-block-background, #0f172a);
  color: var(--editor-code-block-color, #d6deeb);
  font-family: var(--editor-code-block-font-family, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace);
  font-size: var(--editor-code-block-font-size, 0.95em);
  line-height: var(--editor-code-block-line-height, 1.5);
  tab-size: 4;
  white-space: break-spaces;
  overflow-wrap: anywhere;
  border: var(--editor-code-block-border, 1px solid var(--editor-code-block-border-color, #334155));
  border-radius: var(--editor-code-block-border-radius, 6px);
  padding: var(--editor-code-block-padding, 0.75rem 1rem);
  margin: var(--editor-code-block-margin, 0.75rem 0);
  overflow: auto;
  box-shadow: var(--editor-code-block-box-shadow, 0 1px 2px rgba(15, 23, 42, 0.08));
}

${tokenRules}
`;
}

/**
 * Injects the syntax highlight stylesheet into `document.head` if not
 * already present. Uses a well-known id so it is only injected once.
 */
export function installHighlightStyles(doc: Document = document): void {
	const STYLE_ID = 'editor-code-highlight-styles';
	if (doc.getElementById(STYLE_ID)) return;
	const style = doc.createElement('style');
	style.id = STYLE_ID;
	style.textContent = getHighlightStyleSheet();
	doc.head.appendChild(style);
}
