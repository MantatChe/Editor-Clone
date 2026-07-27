// SPDX-License-Identifier: MIT

import { DOCUMENT_OUTLINE_PANEL_CLASS, DOCUMENT_OUTLINE_STYLE_ID } from './constants.js';

const CSS = `
.${DOCUMENT_OUTLINE_PANEL_CLASS} {
	font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
	font-size: 13px;
	line-height: 1.5;
	color: #1e1e1e;
	background: #fafafa;
	border-left: 1px solid #e0e0e0;
	padding: 12px 8px;
	min-width: 160px;
	max-width: 280px;
	overflow-y: auto;
	max-height: 100%;
}
.${DOCUMENT_OUTLINE_PANEL_CLASS}__title {
	font-size: 11px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: #757575;
	margin: 0 4px 8px;
}
.${DOCUMENT_OUTLINE_PANEL_CLASS}__list {
	list-style: none;
	margin: 0;
	padding: 0;
}
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item {
	margin: 0;
	padding: 2px 4px;
	border-radius: 3px;
	cursor: pointer;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	color: #424242;
}
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item:hover {
	background: #e3f2fd;
	color: #1565c0;
}
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item--level-1 { padding-left: 4px; font-weight: 500; }
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item--level-2 { padding-left: 16px; }
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item--level-3 { padding-left: 28px; }
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item--level-4 { padding-left: 40px; }
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item--level-5 { padding-left: 52px; }
.${DOCUMENT_OUTLINE_PANEL_CLASS}__item--level-6 { padding-left: 64px; }
.${DOCUMENT_OUTLINE_PANEL_CLASS}__empty {
	color: #9e9e9e;
	font-style: italic;
	padding: 4px 8px;
}
`;

let installed = false;

export function installDocumentOutlineStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(DOCUMENT_OUTLINE_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = DOCUMENT_OUTLINE_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
