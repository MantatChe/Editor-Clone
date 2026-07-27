// SPDX-License-Identifier: MIT

import {
	DRAG_HANDLE_ATTRIBUTE,
	DRAG_HANDLE_CLASS,
	DRAG_HANDLE_DRAGGING_ATTRIBUTE,
	DRAG_HANDLE_DROP_AFTER_ATTRIBUTE,
	DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE,
	DRAG_HANDLE_ICON_ATTRIBUTE,
	DRAG_HANDLE_STYLE_ID,
} from './constants.js';

const CSS = `
.${DRAG_HANDLE_CLASS},
[${DRAG_HANDLE_ATTRIBUTE}="true"] {
	position: relative;
}
.${DRAG_HANDLE_CLASS}::before,
[${DRAG_HANDLE_ATTRIBUTE}="true"]::before {
	content: attr(${DRAG_HANDLE_ICON_ATTRIBUTE});
	position: absolute;
	inset-inline-start: -22px;
	top: .2em;
	width: 16px;
	height: 20px;
	border-radius: 4px;
	color: #64748b;
	font: 700 16px/20px system-ui, sans-serif;
	letter-spacing: 0;
	text-align: center;
	opacity: 0;
	pointer-events: none;
	user-select: none;
	background: rgba(255, 255, 255, .92);
	box-shadow: 0 0 0 1px rgba(100, 116, 139, .22);
	transition: opacity .12s ease;
	z-index: 3;
}
.${DRAG_HANDLE_CLASS}:hover::before,
[${DRAG_HANDLE_ATTRIBUTE}="true"]:hover::before,
[${DRAG_HANDLE_ATTRIBUTE}="true"][data-editor-clone-block-selected="true"]::before {
	opacity: 1;
}
[${DRAG_HANDLE_DRAGGING_ATTRIBUTE}="true"] {
	opacity: .58;
}
[${DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE}="true"]::after,
[${DRAG_HANDLE_DROP_AFTER_ATTRIBUTE}="true"]::after {
	content: '';
	position: absolute;
	inset-inline: -2px;
	height: 3px;
	border-radius: 999px;
	background: #1e88e5;
	box-shadow: 0 0 0 2px rgba(30, 136, 229, .18);
	pointer-events: none;
	z-index: var(--ck-z-default, 4);
}
[${DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE}="true"]::after {
	top: -5px;
}
[${DRAG_HANDLE_DROP_AFTER_ATTRIBUTE}="true"]::after {
	bottom: -5px;
}
`;

let installed = false;

export function installDragHandleStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(DRAG_HANDLE_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = DRAG_HANDLE_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
