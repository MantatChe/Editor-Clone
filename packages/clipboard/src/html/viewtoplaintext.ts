// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';

export type ViewPlainTextInput = view.ViewDocumentFragment | view.ViewNode;

const BLOCK_ELEMENTS = new Set([
	'address',
	'article',
	'aside',
	'blockquote',
	'caption',
	'div',
	'figcaption',
	'figure',
	'footer',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'header',
	'li',
	'ol',
	'p',
	'pre',
	'section',
	'table',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
	'ul',
]);

const SKIPPED_ELEMENTS = new Set(['script', 'style', 'template']);

/**
 * Serializes an engine view subtree to user-visible plain text for clipboard
 * integrations and public utility consumers.
 */
export function viewToPlainText(input: ViewPlainTextInput): string {
	const chunks: string[] = [];
	appendPlainText(input, chunks);
	return chunks
		.join('')
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.replace(/^\n+|\n+$/g, '');
}

function appendPlainText(input: ViewPlainTextInput, chunks: string[]): void {
	if (input instanceof view.ViewText) {
		chunks.push(input.data);
		return;
	}

	if (input instanceof view.ViewDocumentFragment) {
		appendChildren(input, chunks);
		return;
	}

	if (!(input instanceof view.ViewElement)) return;
	const name = input.name.toLowerCase();
	if (SKIPPED_ELEMENTS.has(name)) return;

	if (name === 'br') {
		chunks.push('\n');
		return;
	}

	if (name === 'img') {
		const alt = input.getAttribute('alt')?.trim();
		if (alt) chunks.push(alt);
		return;
	}

	const isBlock = BLOCK_ELEMENTS.has(name);
	const before = chunks.length;
	appendChildren(input, chunks);
	if (isBlock && chunks.length > before) appendBlockSeparator(chunks);
}

function appendChildren(
	parent: view.ViewDocumentFragment | view.ViewElement,
	chunks: string[],
): void {
	for (const child of parent.getChildren()) appendPlainText(child, chunks);
}

function appendBlockSeparator(chunks: string[]): void {
	const current = chunks.join('');
	if (!current || current.endsWith('\n\n')) return;
	chunks.push(current.endsWith('\n') ? '\n' : '\n\n');
}
