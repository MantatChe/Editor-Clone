// SPDX-License-Identifier: MIT

const OFFICE_HTML_SIGNATURES = [
	/xmlns:o\s*=\s*["']urn:schemas-microsoft-com:office:office/i,
	/xmlns:w\s*=\s*["']urn:schemas-microsoft-com:office:word/i,
	/ProgId\s*:\s*Word\.Document/i,
	/ProgId\s*:\s*Excel\.Sheet/i,
	/\bMso(?:Normal|ListParagraph|Table)\b/,
	/mso-list\s*:/i,
	/urn:schemas-microsoft-com:office:office/i,
	/<(?:td|th|tr|col)\b[^>]*\bclass\s*=\s*["']?[^"'>\s]*\bxl\d+\b/i,
] as const;

/** Returns true when clipboard HTML looks like Word or Excel export markup. */
export function detectOfficeHtml(html: string): boolean {
	return OFFICE_HTML_SIGNATURES.some(pattern => pattern.test(html));
}
