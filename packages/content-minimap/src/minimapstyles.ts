// SPDX-License-Identifier: MIT

import { CONTENT_MINIMAP_PANEL_CLASS, CONTENT_MINIMAP_STYLE_ID } from './constants.js';

const CSS = `
.${CONTENT_MINIMAP_PANEL_CLASS} {
	font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
	font-size: 13px;
	line-height: 1.5;
	color: #1e1e1e;
	background: #fafafa;
	border-left: 1px solid #e0e0e0;
	padding: 12px 8px;
	min-width: 120px;
	overflow: hidden;
	max-height: 100%;
}
.${CONTENT_MINIMAP_PANEL_CLASS}__title {
	font-size: 11px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: #757575;
	margin: 0 4px 8px;
}
.${CONTENT_MINIMAP_PANEL_CLASS}__viewport {
	position: relative;
	overflow: hidden;
	border: 1px solid #e0e0e0;
	border-radius: 4px;
	background: #fff;
	cursor: pointer;
}
.${CONTENT_MINIMAP_PANEL_CLASS}__preview {
	position: relative;
	overflow: hidden;
	pointer-events: none;
}
.${CONTENT_MINIMAP_PANEL_CLASS}__inner {
	pointer-events: none;
	color: #424242;
}
.${CONTENT_MINIMAP_PANEL_CLASS}__indicator {
	position: absolute;
	left: 0;
	right: 0;
	border: 1px solid rgba(21, 101, 192, 0.8);
	background: rgba(21, 101, 192, 0.15);
	border-radius: 2px;
	pointer-events: none;
	box-sizing: border-box;
}
`;

let installed = false;

export function installContentMinimapStyles(): void {
	if (installed) return;
	if (typeof document === 'undefined') return;
	if (document.getElementById(CONTENT_MINIMAP_STYLE_ID)) {
		installed = true;
		return;
	}
	const style = document.createElement('style');
	style.id = CONTENT_MINIMAP_STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
	installed = true;
}
