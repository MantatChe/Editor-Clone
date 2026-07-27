// SPDX-License-Identifier: MIT

import {
	BLOCK_SELECTION_CLASS,
	BLOCK_SELECTION_SELECTED_ATTRIBUTE,
	BLOCK_SELECTION_SELECTED_CLASS,
	BLOCK_SELECTION_STYLE_ID,
} from './constants.js';

const CSS = `
.${BLOCK_SELECTION_CLASS}[${BLOCK_SELECTION_SELECTED_ATTRIBUTE}="true"],
.${BLOCK_SELECTION_SELECTED_CLASS} {
	outline: 2px solid #1e88e5;
	outline-offset: 2px;
	background: rgba(30, 136, 229, .06);
}
.${BLOCK_SELECTION_CLASS}[${BLOCK_SELECTION_SELECTED_ATTRIBUTE}="true"]::selection {
	background: rgba(30, 136, 229, .2);
}
`;

let installed = false;

export function installBlockSelectionStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(BLOCK_SELECTION_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = BLOCK_SELECTION_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
