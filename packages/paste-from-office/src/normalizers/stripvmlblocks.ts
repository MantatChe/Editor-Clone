// SPDX-License-Identifier: MIT

const VML_TAG_RE = /<\/?(?:v:|o:|w:)[^>]*>/gi;

/** Removes VML and other Office-namespaced markup tags from HTML strings. */
export function stripVmlBlocks(html: string): string {
	if (!html) return html;
	return html.replace(VML_TAG_RE, '');
}
