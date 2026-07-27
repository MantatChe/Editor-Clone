// SPDX-License-Identifier: MIT

import {
	PLACEHOLDER_CLASS,
	PLACEHOLDER_EMPTY_ATTRIBUTE,
	PLACEHOLDER_STYLE_ID,
	PLACEHOLDER_VIEW_ATTRIBUTE,
} from './constants.js';

const CSS = `
.${PLACEHOLDER_CLASS}[${PLACEHOLDER_EMPTY_ATTRIBUTE}="true"] {
	position: relative;
}
.${PLACEHOLDER_CLASS}[${PLACEHOLDER_EMPTY_ATTRIBUTE}="true"]::before {
	content: attr(${PLACEHOLDER_VIEW_ATTRIBUTE});
	position: absolute;
	inset-inline-start: 0;
	inset-inline-end: 0;
	text-align: inherit;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
	color: #8a8f98;
	font-style: italic;
	pointer-events: none;
	user-select: none;
	opacity: .82;
}
`;

let installed = false;

export function installPlaceholderStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(PLACEHOLDER_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = PLACEHOLDER_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
