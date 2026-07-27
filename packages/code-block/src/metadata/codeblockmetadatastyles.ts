// SPDX-License-Identifier: MIT

import {
	CODE_BLOCK_METADATA_COPY_BUTTON_CLASS,
	CODE_BLOCK_METADATA_ENTRY_CLASS,
	CODE_BLOCK_METADATA_LAYER_CLASS,
	CODE_BLOCK_METADATA_LINE_NUMBER_CLASS,
	CODE_BLOCK_METADATA_LINE_NUMBERS_CLASS,
	CODE_BLOCK_METADATA_STYLE_ID,
	CODE_BLOCK_METADATA_TITLE_CLASS,
} from './constants.js';

/** Installs editing-only CSS for code block metadata overlays. */
export function installCodeBlockMetadataStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(CODE_BLOCK_METADATA_STYLE_ID)) return;

	const style = document.createElement('style');
	style.id = CODE_BLOCK_METADATA_STYLE_ID;
	style.textContent = `
.${CODE_BLOCK_METADATA_LAYER_CLASS} {
	position: absolute;
	inset: 0;
	pointer-events: none;
	user-select: none;
	-webkit-user-select: none;
	z-index: 8;
	contain: layout paint style;
}
.${CODE_BLOCK_METADATA_ENTRY_CLASS} {
	position: absolute;
	pointer-events: none;
	font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}
.${CODE_BLOCK_METADATA_TITLE_CLASS} {
	position: absolute;
	top: 0.55rem;
	left: 1rem;
	right: 5.25rem;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: #bfdbfe;
	font: 700 0.78rem/1.2 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
	letter-spacing: 0.01em;
}
.${CODE_BLOCK_METADATA_COPY_BUTTON_CLASS} {
	position: absolute;
	top: 0.45rem;
	right: 0.55rem;
	box-sizing: border-box;
	border: 1px solid rgba(148, 163, 184, 0.48);
	border-radius: 999px;
	background: rgba(15, 23, 42, 0.88);
	color: #e2e8f0;
	cursor: pointer;
	font: 700 0.72rem/1 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
	min-height: 1.65rem;
	padding: 0 0.62rem;
	pointer-events: auto;
}
.${CODE_BLOCK_METADATA_COPY_BUTTON_CLASS}:focus {
	outline: 2px solid #93c5fd;
	outline-offset: 2px;
}
.${CODE_BLOCK_METADATA_LINE_NUMBERS_CLASS} {
	position: absolute;
	top: 0.75rem;
	left: 0.5rem;
	box-sizing: border-box;
	width: 2.1rem;
	margin: 0;
	padding: 0 0.45rem 0 0;
	border-right: 1px solid rgba(148, 163, 184, 0.3);
	color: rgba(148, 163, 184, 0.78);
	font: 400 0.95em/1.5 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
	list-style: none;
	text-align: right;
}
.${CODE_BLOCK_METADATA_ENTRY_CLASS}[data-has-title="true"] .${CODE_BLOCK_METADATA_LINE_NUMBERS_CLASS} {
	top: 2.35rem;
}
.${CODE_BLOCK_METADATA_LINE_NUMBER_CLASS} {
	display: block;
	height: 1.5em;
	line-height: 1.5;
}
`;
	document.head.append(style);
}
