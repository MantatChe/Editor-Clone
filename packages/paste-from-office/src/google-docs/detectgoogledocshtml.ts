// SPDX-License-Identifier: MIT

const GOOGLE_DOCS_HTML_SIGNATURES = [
	/docs-internal-guid/i,
	/google-sheets-html-origin/i,
	/content=["']Google Docs/i,
	/<b[^>]*style=["'][^"']*font-weight\s*:\s*normal/i,
] as const;

/** Returns true when clipboard HTML looks like Google Docs export markup. */
export function detectGoogleDocsHtml(html: string): boolean {
	return GOOGLE_DOCS_HTML_SIGNATURES.some(pattern => pattern.test(html));
}
