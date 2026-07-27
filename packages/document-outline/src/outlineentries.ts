// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

const HEADING_RE = /^heading([1-6])$/;

export interface OutlineEntry {
	readonly level: number;
	readonly text: string;
	readonly element: model.Element;
}

export interface CollectOutlineEntriesOptions {
	readonly includeEmptyHeadings?: boolean;
}

/**
 * Collect heading elements (`heading1`–`heading6`) from the document root in
 * document order, extracting their plain-text content for the sidebar labels.
 */
export function collectOutlineEntries(
	root: model.Element | model.DocumentFragment,
	options: CollectOutlineEntriesOptions = {},
): OutlineEntry[] {
	const entries: OutlineEntry[] = [];
	walkChildren(root, entries, options);
	return entries;
}

function walkChildren(
	parent: model.Element | model.DocumentFragment,
	entries: OutlineEntry[],
	options: CollectOutlineEntriesOptions,
): void {
	for (const child of parent.getChildren()) {
		if (child instanceof model.Element) {
			const match = HEADING_RE.exec(child.name);
			if (match) {
				const level = Number(match[1]);
				const text = extractText(child);
				if (text || options.includeEmptyHeadings === true) {
					entries.push({ level, text, element: child });
				}
			} else {
				walkChildren(child, entries, options);
			}
		}
	}
}

function extractText(element: model.Element): string {
	let out = '';
	for (const child of element.getChildren()) {
		if (child instanceof model.Text) {
			out += child.data;
		} else if (child instanceof model.Element) {
			out += extractText(child);
		}
	}
	return out.trim();
}
