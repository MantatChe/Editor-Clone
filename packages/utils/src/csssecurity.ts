// SPDX-License-Identifier: MIT

const CSS_COMMENT_RE = /\/\*[\s\S]*?\*\//g;
const UNSAFE_CSS_VALUE_RE = /expression\s*\(|url\s*\(\s*['"]?\s*(?:javascript|vbscript|data:text\/html)\s*:/i;

/** Removes CSS comments before security-sensitive token checks. */
export function stripCssComments(value: string): string {
	return value.replace(CSS_COMMENT_RE, '');
}

/** Detects executable CSS patterns, including identifiers split by comments. */
export function isUnsafeCssValue(value: string): boolean {
	return UNSAFE_CSS_VALUE_RE.test(value) || UNSAFE_CSS_VALUE_RE.test(stripCssComments(value));
}
