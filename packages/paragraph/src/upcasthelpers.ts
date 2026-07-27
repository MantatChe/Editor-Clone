// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';

type UpcastResult = conversion.UpcastResult;

/**
 * Flatten inline wrapper paragraphs produced by phrasing-content upcast
 * (e.g. `<strong>`) into direct children of a block `<p>`.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-p-element
 */
export function flattenInlineParagraphWrappers(children: UpcastResult[]): UpcastResult[] {
	const flat: UpcastResult[] = [];
	for (const child of children) {
		if ('name' in child && child.name === 'paragraph') {
			for (const nested of child.children ?? []) {
				flat.push(nested);
			}
			continue;
		}
		flat.push(child);
	}
	return flat;
}
