// SPDX-License-Identifier: MIT

import { BLOCK_TOOLBAR_ATTRIBUTE, BLOCK_TOOLBAR_CLASS, BLOCK_TOOLBAR_STYLE_ID } from './constants.js';

const CSS = `
.${BLOCK_TOOLBAR_CLASS},
[${BLOCK_TOOLBAR_ATTRIBUTE}="true"] {
	font: 13px/1.2 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
.${BLOCK_TOOLBAR_CLASS} button,
.${BLOCK_TOOLBAR_CLASS} select {
	font: inherit;
}
.${BLOCK_TOOLBAR_CLASS} button:focus-visible,
.${BLOCK_TOOLBAR_CLASS} select:focus-visible {
	outline: 2px solid #1e88e5;
	outline-offset: 2px;
}
`;

let installed = false;

export function installBlockToolbarStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(BLOCK_TOOLBAR_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = BLOCK_TOOLBAR_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
