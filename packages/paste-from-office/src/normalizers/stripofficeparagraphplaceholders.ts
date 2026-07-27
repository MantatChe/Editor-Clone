// SPDX-License-Identifier: MIT

const OFFICE_PARAGRAPH_PLACEHOLDER_RE = /<o:p\b[^>]*>([\s\S]*?)<\/o:p>/gi;

/**
 * Removes Word's `<o:p>` paragraph placeholder islands.
 *
 * Historically `<o:p>` was always stripped, but for some documents Word uses `<o:p>` as
 * lightweight inline placeholders that can carry meaningful text. When text-like content is
 * present inside the element, it should be preserved while still removing placeholder-only
 * values such as `&nbsp;`.
 */
export function stripOfficeParagraphPlaceholders(html: string): string {
	if (!html) return html;
	return html.replace(OFFICE_PARAGRAPH_PLACEHOLDER_RE, (_match, content: string) => {
		const trimmed = String(content).replace(/\u00a0|&nbsp;|&#160;/gi, '').trim();

		return trimmed ? content : '';
	});
}
