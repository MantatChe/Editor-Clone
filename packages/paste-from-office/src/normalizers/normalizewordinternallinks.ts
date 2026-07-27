// SPDX-License-Identifier: MIT

const WORD_INTERNAL_FILE_LINK_RE = /\bhref\s*=\s*(["'])(?:file|filesystem):[^"']*#([^"'#<>\s][^"'#<>]*)\1/giu;

/**
 * Converts Word internal document links pasted by legacy IE from absolute local
 * file references to in-document fragment links.
 *
 * Word can emit links such as `file:///C:/doc.doc#_Toc123`. The local file path
 * is unusable and unsafe after paste, but the fragment identifies the anchor
 * target that is present in the same clipboard payload.
 */
export function normalizeWordInternalLinks(html: string): string {
	return html.replace(WORD_INTERNAL_FILE_LINK_RE, (_match, quote: string, fragment: string) => {
		return `href=${quote}#${fragment}${quote}`;
	});
}
