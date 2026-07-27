// SPDX-License-Identifier: MIT

import { PAGE_BREAK_CLASS, PAGE_BREAK_STYLE_ID } from './constants.js';

const CSS = `
.page-break.editor-page-break-widget,
.editor-page-break-widget.page-break {
	display: block;
	margin: 1.25em 0;
	border: 0;
	border-top: 2px dashed #bdbdbd;
	position: relative;
	min-height: 0;
	padding-top: 0.75em;
	text-align: center;
	pointer-events: none;
	user-select: none;
}
.page-break.editor-page-break-widget::before,
.editor-page-break-widget.page-break::before {
	content: 'Page break';
	display: inline-block;
	padding: 0 0.75em;
	font: 600 11px/1 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
	letter-spacing: 0.04em;
	text-transform: uppercase;
	color: #757575;
	background: #fafafa;
	position: relative;
	z-index: 1;
	top: -0.65em;
}
`;

let installed = false;

export function installPageBreakStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(PAGE_BREAK_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = PAGE_BREAK_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}

export function pageBreakClassSelector(): string {
	return `.${PAGE_BREAK_CLASS}`;
}
