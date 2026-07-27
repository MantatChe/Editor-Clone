// SPDX-License-Identifier: MIT

import {
	INVISIBLE_CHARACTERS_LAYER_CLASS,
	INVISIBLE_CHARACTERS_MARKER_CLASS,
	INVISIBLE_CHARACTERS_ROOT_CLASS,
	INVISIBLE_CHARACTERS_STYLE_ID,
} from './constants.js';

/** Installs editing-only CSS for invisible character overlay markers. */
export function installInvisibleCharactersStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(INVISIBLE_CHARACTERS_STYLE_ID)) return;

	const style = document.createElement('style');
	style.id = INVISIBLE_CHARACTERS_STYLE_ID;
	style.textContent = `
.${INVISIBLE_CHARACTERS_ROOT_CLASS} {
	position: relative;
}
.${INVISIBLE_CHARACTERS_LAYER_CLASS} {
	position: absolute;
	inset: 0;
	pointer-events: none;
	user-select: none;
	-webkit-user-select: none;
	z-index: 6;
	overflow: hidden;
	contain: layout paint style;
}
.${INVISIBLE_CHARACTERS_MARKER_CLASS} {
	position: absolute;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 0.75em;
	height: 1em;
	padding: 0 0.08em;
	border-radius: 2px;
	background: rgba(14, 165, 233, 0.12);
	color: #0369a1;
	font: 700 11px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
	letter-spacing: -0.02em;
	transform: translate(-50%, -0.08em);
	pointer-events: none;
	white-space: nowrap;
}
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="space"],
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="nbsp"],
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="narrowNbsp"] {
	background: transparent;
	color: rgba(2, 132, 199, 0.78);
	font-size: 14px;
}
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="tab"] {
	background: rgba(79, 70, 229, 0.12);
	color: #4338ca;
	min-width: 1.2em;
}
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="hardBreak"] {
	background: rgba(16, 185, 129, 0.12);
	color: #047857;
}
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="paragraphEnd"] {
	background: rgba(147, 51, 234, 0.12);
	color: #7e22ce;
	transform: translate(0.1em, -0.08em);
}
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="zwsp"],
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="zwnj"],
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="zwj"],
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="wordJoiner"],
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="bom"],
.${INVISIBLE_CHARACTERS_MARKER_CLASS}[data-kind="softHyphen"] {
	background: rgba(244, 63, 94, 0.14);
	color: #be123c;
	font-size: 8px;
	letter-spacing: -0.05em;
}
.${INVISIBLE_CHARACTERS_MARKER_CLASS}.is-virtual {
	opacity: 0.72;
}
`;
	document.head.append(style);
}
