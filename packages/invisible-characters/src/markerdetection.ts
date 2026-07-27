// SPDX-License-Identifier: MIT

import { INVISIBLE_CHARACTERS_LAYER_CLASS } from './constants.js';

export type InvisibleCharacterKind =
	| 'space'
	| 'tab'
	| 'nbsp'
	| 'narrowNbsp'
	| 'zwsp'
	| 'zwnj'
	| 'zwj'
	| 'wordJoiner'
	| 'bom'
	| 'softHyphen'
	| 'hardBreak'
	| 'paragraphEnd';

export interface InvisibleCharacterMarkerDescriptor {
	readonly kind: InvisibleCharacterKind;
	readonly symbol: string;
	readonly label: string;
	readonly node: Node;
	readonly offset: number | null;
}

export interface InvisibleCharacterRule {
	readonly kind: InvisibleCharacterKind;
	readonly symbol: string;
	readonly label: string;
}

const CHARACTER_RULES = new Map<string, InvisibleCharacterRule>([
	[' ', { kind: 'space', symbol: '·', label: 'Space' }],
	['\t', { kind: 'tab', symbol: '→', label: 'Tab' }],
	['\u00a0', { kind: 'nbsp', symbol: '⍽', label: 'No-break space' }],
	['\u202f', { kind: 'narrowNbsp', symbol: '⍽', label: 'Narrow no-break space' }],
	['\u200b', { kind: 'zwsp', symbol: 'ZWSP', label: 'Zero width space' }],
	['\u200c', { kind: 'zwnj', symbol: 'ZWNJ', label: 'Zero width non-joiner' }],
	['\u200d', { kind: 'zwj', symbol: 'ZWJ', label: 'Zero width joiner' }],
	['\u2060', { kind: 'wordJoiner', symbol: 'WJ', label: 'Word joiner' }],
	['\ufeff', { kind: 'bom', symbol: 'BOM', label: 'Byte order mark' }],
	['\u00ad', { kind: 'softHyphen', symbol: 'SHY', label: 'Soft hyphen' }],
]);

const PARAGRAPH_MARK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI']);
const CONTAINER_MARK_TAGS = new Set(['BLOCKQUOTE', 'PRE']);
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'SELECT', 'OPTION']);

/** Collects all invisible character markers for an editable DOM subtree. */
export function collectInvisibleCharacterMarkers(root: ParentNode): InvisibleCharacterMarkerDescriptor[] {
	const markers: InvisibleCharacterMarkerDescriptor[] = [];
	walkNode(root as Node, markers);
	return markers;
}

/** Returns the immutable character marker rules used by the collector. */
export function getInvisibleCharacterRules(): ReadonlyMap<string, InvisibleCharacterRule> {
	return CHARACTER_RULES;
}

function walkNode(node: Node, markers: InvisibleCharacterMarkerDescriptor[]): void {
	if (isElement(node)) {
		if (shouldSkipElement(node)) return;
		if (node.tagName === 'BR') {
			markers.push({ kind: 'hardBreak', symbol: '↵', label: 'Hard break', node, offset: null });
			return;
		}
	}

	if (node.nodeType === Node.TEXT_NODE) {
		collectTextNodeMarkers(node, markers);
		return;
	}

	for (const child of Array.from(node.childNodes)) {
		walkNode(child, markers);
	}

	if (isElement(node) && shouldMarkParagraphEnd(node)) {
		markers.push({ kind: 'paragraphEnd', symbol: '¶', label: 'Paragraph end', node, offset: null });
	}
}

function collectTextNodeMarkers(node: Node, markers: InvisibleCharacterMarkerDescriptor[]): void {
	const data = node.textContent ?? '';
	for (let offset = 0; offset < data.length; offset++) {
		const rule = CHARACTER_RULES.get(data[offset]!);
		if (!rule) continue;
		markers.push({ ...rule, node, offset });
	}
}

function shouldSkipElement(element: Element): boolean {
	if (element.classList.contains(INVISIBLE_CHARACTERS_LAYER_CLASS)) return true;
	if (SKIP_TAGS.has(element.tagName)) return true;
	return (
		element.getAttribute('aria-hidden') === 'true' && element.classList.contains(INVISIBLE_CHARACTERS_LAYER_CLASS)
	);
}

function shouldMarkParagraphEnd(element: Element): boolean {
	if (PARAGRAPH_MARK_TAGS.has(element.tagName)) return true;
	if (!CONTAINER_MARK_TAGS.has(element.tagName)) return false;
	return element.textContent !== null;
}

function isElement(node: Node): node is Element {
	return node.nodeType === Node.ELEMENT_NODE;
}
