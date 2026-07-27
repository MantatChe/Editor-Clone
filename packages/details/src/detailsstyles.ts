// SPDX-License-Identifier: MIT

import {
	DETAILS_CLASS,
	DETAILS_COLLAPSED_MARKER_ATTRIBUTE,
	DETAILS_CONTENT_CLASS,
	DETAILS_STYLE_ID,
	DETAILS_SUMMARY_CLASS,
} from './constants.js';

/** Installs lightweight editing styles for semantic details sections. */
export function installDetailsStyles(doc?: Document): void {
	const targetDocument = doc ?? (typeof document === 'undefined' ? null : document);
	if (!targetDocument || targetDocument.getElementById(DETAILS_STYLE_ID)) return;
	const style = targetDocument.createElement('style');
	style.id = DETAILS_STYLE_ID;
	style.textContent = `
.${DETAILS_CLASS} {
	border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
	border-radius: 10px;
	padding: 0.45rem 0.75rem 0.65rem;
	margin: 0.75rem 0;
	background: color-mix(in srgb, Canvas 92%, currentColor 8%);
}
.${DETAILS_CLASS} > .${DETAILS_SUMMARY_CLASS} {
	cursor: text;
	font-weight: 650;
	outline: none;
	padding: 0.15rem 0;
}
.${DETAILS_CLASS} > .${DETAILS_CONTENT_CLASS} {
	margin-top: 0.5rem;
	padding-left: 1.15rem;
	border-left: 2px solid color-mix(in srgb, currentColor 18%, transparent);
	outline: none;
}
.${DETAILS_CLASS}[${DETAILS_COLLAPSED_MARKER_ATTRIBUTE}="true"] > .${DETAILS_CONTENT_CLASS} {
	display: none;
}
`;
	targetDocument.head.append(style);
}
