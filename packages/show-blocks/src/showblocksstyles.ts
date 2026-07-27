// SPDX-License-Identifier: MIT

import { SHOW_BLOCKS_ROOT_CLASS, SHOW_BLOCKS_STYLE_ID } from './constants.js';

const BLOCK_LABEL_RULES: ReadonlyArray<readonly [string, string]> = [
	['p, .editor-paragraph', 'P'],
	['h1, .editor-heading1', 'H1'],
	['h2, .editor-heading2', 'H2'],
	['h3, .editor-heading3', 'H3'],
	['h4, .editor-heading4', 'H4'],
	['h5, .editor-heading5', 'H5'],
	['h6, .editor-heading6', 'H6'],
	['blockquote, .editor-block-quote', 'BLOCKQUOTE'],
	['pre, .editor-code-block', 'PRE'],
	['table, .editor-table', 'TABLE'],
	['figure.image, .editor-image', 'IMAGE'],
	['figure.media, .editor-media-embed', 'MEDIA'],
	['fieldset', 'FIELDSET'],
	['legend', 'LEGEND'],
	['li, .editor-list-item', 'LI'],
	['li > p, .editor-list-item > p, .editor-list-item > .editor-paragraph', 'LI'],
];

/** Installs editing-only CSS that overlays semantic block labels when enabled. */
export function installShowBlocksStyles(): void {
	if (typeof document === 'undefined' || document.getElementById(SHOW_BLOCKS_STYLE_ID)) return;

	const selectors = BLOCK_LABEL_RULES.flatMap(([selector]) => scopeSelectors(selector)).join(',\n');
	const labelRules = BLOCK_LABEL_RULES.map(
		([selector, label]) => `
${scopeSelectors(selector)
	.map(scoped => `${scoped}::before`)
	.join(',\n')} {
	content: '${label}';
	position: absolute;
	top: 0.15rem;
	inset-inline-start: 0.15rem;
	padding: 0.05rem 0.25rem;
	border-radius: 2px;
	background: rgba(15, 23, 42, 0.72);
	color: #fff;
	font: 600 10px/1.2 system-ui, sans-serif;
	letter-spacing: 0.04em;
	text-transform: uppercase;
	pointer-events: none;
	z-index: 1;
}`,
	).join('\n');

	const style = document.createElement('style');
	style.id = SHOW_BLOCKS_STYLE_ID;
	style.textContent = `
${selectors} {
	position: relative;
	box-shadow: inset 0 0 0 1px rgba(30, 136, 229, 0.55);
	box-decoration-break: clone;
	-webkit-box-decoration-break: clone;
}
.${SHOW_BLOCKS_ROOT_CLASS} .editor-table-cell > p:first-child,
.${SHOW_BLOCKS_ROOT_CLASS} td > p:first-child,
.${SHOW_BLOCKS_ROOT_CLASS} th > p:first-child {
	padding-top: max(1.25rem, var(--editor-show-blocks-label-offset, 1.25rem));
}
.${SHOW_BLOCKS_ROOT_CLASS} [dir="rtl"] pre::before,
.${SHOW_BLOCKS_ROOT_CLASS} pre[dir="rtl"]::before,
.${SHOW_BLOCKS_ROOT_CLASS} [dir="rtl"] .editor-code-block::before,
.${SHOW_BLOCKS_ROOT_CLASS} .editor-code-block[dir="rtl"]::before {
	inset-inline-start: auto;
	inset-inline-end: 0.15rem;
}
${labelRules}
`;
	document.head.append(style);
}

export function getBlockLabelRules(): ReadonlyArray<readonly [string, string]> {
	return BLOCK_LABEL_RULES;
}

function scopeSelectors(selector: string): string[] {
	return selector
		.split(',')
		.map(part => part.trim())
		.filter(Boolean)
		.map(part => `.${SHOW_BLOCKS_ROOT_CLASS} ${part}`);
}
