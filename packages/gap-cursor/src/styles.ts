// SPDX-License-Identifier: MIT

import { GAP_CURSOR_AFTER_ATTRIBUTE, GAP_CURSOR_BEFORE_ATTRIBUTE, GAP_CURSOR_STYLE_ID } from './constants.js';

const CSS = `
[${GAP_CURSOR_BEFORE_ATTRIBUTE}="true"],
[${GAP_CURSOR_AFTER_ATTRIBUTE}="true"] {
	position: relative;
}
[${GAP_CURSOR_BEFORE_ATTRIBUTE}="true"]::before,
[${GAP_CURSOR_AFTER_ATTRIBUTE}="true"]::after {
	content: '';
	display: block;
	position: absolute;
	left: 0;
	right: 0;
	height: 2px;
	background: #1e88e5;
	box-shadow: 0 0 0 2px rgba(30, 136, 229, .16);
	pointer-events: none;
	z-index: 2;
}
[${GAP_CURSOR_BEFORE_ATTRIBUTE}="true"]::before {
	top: -3px;
}
[${GAP_CURSOR_AFTER_ATTRIBUTE}="true"]::after {
	bottom: -3px;
}
`;

let installed = false;

export function installGapCursorStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(GAP_CURSOR_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = GAP_CURSOR_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
