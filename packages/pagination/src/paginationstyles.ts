// SPDX-License-Identifier: MIT

import { PAGINATION_OVERLAY_CLASS, PAGINATION_ROOT_CLASS, PAGINATION_STYLE_ID } from './constants.js';

const CSS = `
.${PAGINATION_ROOT_CLASS} {
	position: relative;
}
.${PAGINATION_OVERLAY_CLASS} {
	position: absolute;
	inset: 0 auto auto 0;
	width: 100%;
	pointer-events: none;
	z-index: 1;
}
.${PAGINATION_OVERLAY_CLASS} .editor-pagination-page-frame {
	box-sizing: border-box;
	border-left: 1px solid #e8eaf6;
	border-right: 1px solid #e8eaf6;
	background: rgba(255, 255, 255, 0.35);
}
.${PAGINATION_OVERLAY_CLASS} .editor-pagination-break {
	position: absolute;
	left: 0;
	right: 0;
	border-top: 2px dashed #c5cae9;
}
.${PAGINATION_OVERLAY_CLASS} .editor-pagination-margin {
	position: absolute;
	top: 0;
	bottom: 0;
	width: 1px;
	background: #e8eaf6;
}
.${PAGINATION_OVERLAY_CLASS} .editor-pagination-margin--left {
	left: 0;
}
.${PAGINATION_OVERLAY_CLASS} .editor-pagination-margin--right {
	left: 0;
}
.${PAGINATION_OVERLAY_CLASS} .editor-pagination-margin--top,
.${PAGINATION_OVERLAY_CLASS} .editor-pagination-margin--bottom {
	left: 0;
	right: 0;
	height: 0;
	border-top: 1px solid #e8eaf6;
}
`;

let installed = false;

export function installPaginationStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(PAGINATION_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = PAGINATION_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
