// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import type { OutlineEntry } from '@editor-clone/document-outline';

export const LIST_CLASS = 'table-of-contents__list';
export const ITEM_CLASS = 'table-of-contents__item';
export const TOC_ENTRY_INDEX_ATTR = 'data-toc-entry-index';

interface TocListWriter {
	createList(className: string): view.ContainerElement;
	createItem(level: number, index: number): view.ContainerElement;
	appendText(parent: view.ContainerElement, text: string): void;
	appendChild(parent: view.ViewElement | view.ContainerElement, child: view.ViewNode): void;
}

export function appendNestedListItems(
	writer: view.DowncastWriter,
	rootList: view.ContainerElement,
	entries: readonly OutlineEntry[],
	untitledLabel: string,
): void {
	appendNestedListItemsWithAdapter(createDowncastAdapter(writer), rootList, entries, untitledLabel);
}

export function appendNestedListItemsInView(
	writer: view.ViewWriter,
	rootList: view.ViewElement,
	entries: readonly OutlineEntry[],
	untitledLabel: string,
): void {
	appendNestedListItemsWithAdapter(createViewAdapter(writer), rootList, entries, untitledLabel);
}

function createDowncastAdapter(writer: view.DowncastWriter): TocListWriter {
	return {
		createList: className => writer.createContainerElement('ol', { class: className }),
		createItem: (level, index) =>
			writer.createContainerElement('li', {
				class: `${ITEM_CLASS} ${ITEM_CLASS}--level-${level}`,
				[TOC_ENTRY_INDEX_ATTR]: String(index),
			}),
		appendText: (parent, text) => {
			writer.append(parent, writer.createText(text));
		},
		appendChild: (parent, child) => {
			writer.append(parent, child);
		},
	};
}

function createViewAdapter(writer: view.ViewWriter): TocListWriter {
	const withClass = (element: view.ContainerElement, className: string): view.ContainerElement => {
		writer.setAttribute(element, 'class', className);
		return element;
	};

	return {
		createList: className => withClass(writer.createContainerElement('ol'), className),
		createItem: (level, index) => {
			const item = writer.createContainerElement('li');
			writer.setAttribute(item, 'class', `${ITEM_CLASS} ${ITEM_CLASS}--level-${level}`);
			writer.setAttribute(item, TOC_ENTRY_INDEX_ATTR, String(index));
			return item;
		},
		appendText: (parent, text) => {
			writer.append(parent, writer.createText(text));
		},
		appendChild: (parent, child) => {
			writer.append(parent, child);
		},
	};
}

function appendNestedListItemsWithAdapter(
	writer: TocListWriter,
	rootList: view.ViewElement,
	entries: readonly OutlineEntry[],
	untitledLabel: string,
): void {
	const firstLevel = entries[0]?.level ?? 1;
	appendNestedListItemsRecursive(writer, rootList, entries, 0, firstLevel, untitledLabel);
}

function appendNestedListItemsRecursive(
	writer: TocListWriter,
	list: view.ViewElement,
	entries: readonly OutlineEntry[],
	startIndex: number,
	minLevel: number,
	untitledLabel: string,
): number {
	let index = startIndex;
	while (index < entries.length) {
		const entry = entries[index];
		if (!entry || entry.level < minLevel || entry.level > minLevel) break;

		const item = writer.createItem(entry.level, index);
		writer.appendText(item, entry.text || untitledLabel);
		writer.appendChild(list, item);
		index++;

		const nextEntry = entries[index];
		if (nextEntry && nextEntry.level > entry.level) {
			const nestedList = writer.createList(LIST_CLASS);
			writer.appendChild(item, nestedList);
			index = appendNestedListItemsRecursive(writer, nestedList, entries, index, entry.level + 1, untitledLabel);
		}
	}
	return index;
}
