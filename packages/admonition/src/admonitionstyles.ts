// SPDX-License-Identifier: MIT

import {
	ADMONITION_CONTENT_EDITING_CLASS,
	ADMONITION_EDITING_CLASS,
	ADMONITION_STYLE_ID,
	ADMONITION_TITLE_EDITING_CLASS,
	ADMONITION_TITLE_ICON_ATTRIBUTE,
} from './constants.js';

/** Installs editing styles for semantic admonition blocks. */
export function installAdmonitionStyles(doc?: Document): void {
	const targetDocument = doc ?? (typeof document === 'undefined' ? null : document);
	if (!targetDocument || targetDocument.getElementById(ADMONITION_STYLE_ID)) return;
	const style = targetDocument.createElement('style');
	style.id = ADMONITION_STYLE_ID;
	style.textContent = `
.${ADMONITION_EDITING_CLASS} {
	border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
	border-left-width: 5px;
	border-radius: 12px;
	padding: 0.65rem 0.85rem;
	margin: 0.85rem 0;
	background: color-mix(in srgb, Canvas 92%, currentColor 8%);
}
.${ADMONITION_EDITING_CLASS}--tip { border-left-color: #22a06b; }
.${ADMONITION_EDITING_CLASS}--warning { border-left-color: #f59e0b; }
.${ADMONITION_EDITING_CLASS}--danger { border-left-color: #dc2626; }
.${ADMONITION_EDITING_CLASS}--info { border-left-color: #2563eb; }
.${ADMONITION_EDITING_CLASS}--note { border-left-color: #7c3aed; }
.${ADMONITION_EDITING_CLASS} > .${ADMONITION_TITLE_EDITING_CLASS} {
	font-weight: 700;
	outline: none;
	margin: 0 0 0.35rem;
}
.${ADMONITION_EDITING_CLASS} > .${ADMONITION_TITLE_EDITING_CLASS}::before {
	content: attr(${ADMONITION_TITLE_ICON_ATTRIBUTE});
	display: inline-block;
	min-width: 1.4em;
	margin-right: 0.25em;
}
.${ADMONITION_EDITING_CLASS} > .${ADMONITION_CONTENT_EDITING_CLASS} {
	outline: none;
}
.${ADMONITION_EDITING_CLASS} > .${ADMONITION_CONTENT_EDITING_CLASS} > :first-child { margin-top: 0; }
.${ADMONITION_EDITING_CLASS} > .${ADMONITION_CONTENT_EDITING_CLASS} > :last-child { margin-bottom: 0; }
`;
	targetDocument.head.append(style);
}
