// SPDX-License-Identifier: MIT

/**
 * Clean-room inline SVG for the paragraph toolbar button.
 *
 * The glyph is a small paragraph mark assembled from simple geometric paths so
 * the icon-only toolbar button never renders as an empty square.
 */
export const PARAGRAPH_ICON_SVG =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' +
	'<path d="M7.8 4h7.2v2H13v10h-2V6H9.8v10h-2V11.8A3.9 3.9 0 0 1 7.8 4Zm0 2a1.9 1.9 0 0 0 0 3.8H11V6H7.8Z" fill="currentColor"/>' +
	'<path d="M4 5.5h2.2M4 9.8h2.2M4 14.1h2.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' +
	'</svg>';
