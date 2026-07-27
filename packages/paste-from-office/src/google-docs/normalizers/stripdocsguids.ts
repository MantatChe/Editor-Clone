// SPDX-License-Identifier: MIT

const DOCS_GUID_ATTR_RE = /\s+id=(["'])docs-internal-guid-[^"']*\1/gi;

/** Strips docs-internal-guid attributes from Google Docs wrapper elements. */
export function stripDocsGuids(html: string): string {
	return html.replace(DOCS_GUID_ATTR_RE, '');
}
