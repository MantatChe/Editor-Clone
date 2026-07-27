// SPDX-License-Identifier: MIT

import { view, type conversion } from '@editor-clone/engine';
import { LIST_MODEL } from '../constants.js';

export type UpcastResult = conversion.UpcastResult;

const EXPLICIT_LIST_ITEM_BLOCK_TAGS = new Set([
	'p',
	'div',
	'section',
	'article',
	'aside',
	'header',
	'footer',
	'main',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'pre',
	'blockquote',
	'figure',
	'table',
	'ul',
	'ol',
]);

/**
 * Normalize `<li>` children for the data pipeline.
 *
 * - Inline-only list items stay in the compact P3-S01 form (`listItem > $text`).
 * - List items with explicit block DOM children preserve those blocks as model
 *   children (`listItem > paragraph/heading/codeBlock/list`).
 * - Inline runs adjacent to block DOM children are wrapped into paragraph model
 *   blocks so no text is stranded among block children.
 */
export function normalizeListItemChildren(
	viewListItem: view.ViewElement,
	children: readonly UpcastResult[],
): UpcastResult[] {
	const viewChildren = [...viewListItem.getChildren()];
	const hasExplicitBlocks = viewChildren.some(isExplicitListItemBlockView);
	if (!hasExplicitBlocks) return flattenParagraphWrappers(children);

	const out: UpcastResult[] = [];
	let inlineBuffer: UpcastResult[] = [];
	const flushInline = () => {
		const flat = flattenParagraphWrappers(inlineBuffer).filter(hasMeaningfulResult);
		if (flat.length > 0) out.push({ name: 'paragraph', children: flat });
		inlineBuffer = [];
	};

	for (const child of children) {
		const normalizedText = normalizeFormattingTextResult(child);
		if (normalizedText === null) continue;
		if (isExplicitListItemBlockResult(normalizedText)) {
			flushInline();
			out.push(normalizedText);
			continue;
		}
		inlineBuffer.push(normalizedText);
	}
	flushInline();
	return out;
}

export function flattenParagraphWrappers(children: readonly UpcastResult[]): UpcastResult[] {
	const flat: UpcastResult[] = [];
	for (const child of children) {
		if (!('type' in child) && child.name === 'paragraph') {
			flat.push(...flattenParagraphWrappers(child.children ?? []));
			continue;
		}
		flat.push(child);
	}
	return flat;
}

export function hasBlockLikeListItemChild(children: readonly UpcastResult[]): boolean {
	return (
		children.some(child => !('type' in child) && (child.name === LIST_MODEL || child.name !== 'paragraph')) ||
		children.some(child => !('type' in child) && child.name === 'paragraph')
	);
}

function isExplicitListItemBlockView(child: view.ViewNode): boolean {
	return child instanceof view.ViewElement && EXPLICIT_LIST_ITEM_BLOCK_TAGS.has(child.name);
}

function isExplicitListItemBlockResult(child: UpcastResult): boolean {
	return (
		!('type' in child) &&
		(child.name === LIST_MODEL ||
			child.name === 'paragraph' ||
			child.name === 'codeBlock' ||
			child.name === 'blockQuote' ||
			child.name === 'image' ||
			child.name === 'imageBlock' ||
			child.name === 'mediaEmbed' ||
			child.name === 'table' ||
			child.name === 'htmlObject' ||
			child.name.startsWith('heading'))
	);
}

function hasMeaningfulResult(child: UpcastResult): boolean {
	if ('type' in child) return child.data.length > 0;
	return (child.children?.length ?? 0) > 0;
}

function normalizeFormattingTextResult(child: UpcastResult): UpcastResult | null {
	if (!('type' in child) || child.type !== 'text') return child;
	const data = trimHtmlFormattingWhitespace(child.data);
	if (data.length === 0) return null;
	return data === child.data ? child : { ...child, data };
}

function trimHtmlFormattingWhitespace(data: string): string {
	if (!/[\n\r]/.test(data)) return data;
	return data.replace(/^[\t\n\r ]+/u, '').replace(/[\t\n\r ]+$/u, '');
}
