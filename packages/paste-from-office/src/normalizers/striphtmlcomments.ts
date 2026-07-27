// SPDX-License-Identifier: MIT

const HTML_COMMENT_RE = /<!--([\s\S]*?)-->/g;

/** Removes Word/Docs clipboard HTML comments before they reach data conversion. */
export function stripHtmlComments(html: string): string {
	return html.replace(HTML_COMMENT_RE, '');
}
