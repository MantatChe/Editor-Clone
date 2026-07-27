// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { view } from '@editor-clone/engine';
import type { OutlineEntry } from '@editor-clone/document-outline';
import { appendNestedListItems, TOC_ENTRY_INDEX_ATTR } from '../src/toclist.js';

describe('appendNestedListItems', () => {
	it('creates nested ordered lists by heading level', () => {
		const doc = new view.ViewDocument();
		const writer = new view.DowncastWriter(doc);
		const rootList = writer.createContainerElement('ol');

		const entries: OutlineEntry[] = [
			{ level: 1, text: 'Title', element: {} as OutlineEntry['element'] },
			{ level: 2, text: 'Section', element: {} as OutlineEntry['element'] },
			{ level: 3, text: 'Sub', element: {} as OutlineEntry['element'] },
		];

		appendNestedListItems(writer, rootList, entries, 'Untitled');

		const topItems = [...rootList.getChildren()].filter(child => child instanceof view.ViewElement);
		expect(topItems).toHaveLength(1);
		const titleItem = topItems[0] as view.ViewElement;
		const nestedOl = [...titleItem.getChildren()].find(
			child => child instanceof view.ViewElement && child.name === 'ol',
		) as view.ViewElement | undefined;
		expect(nestedOl).toBeTruthy();
		expect(titleItem.getAttribute(TOC_ENTRY_INDEX_ATTR)).toBe('0');
	});
});
