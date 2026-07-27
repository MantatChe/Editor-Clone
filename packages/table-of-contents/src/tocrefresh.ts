// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import type { OutlineEntry } from '@editor-clone/document-outline';
import { TABLE_OF_CONTENTS_MODEL } from './constants.js';
import { collectTocEntries } from './tocentries.js';
import { ITEM_CLASS, appendNestedListItemsInView } from './toclist.js';

export function refreshAllTableOfContentsWidgets(editor: Editor): void {
	const root = editor.model.getRoot('main');
	if (!root) return;

	for (const child of root.getChildren()) {
		if (child instanceof model.Element) {
			visitForToc(child, toc => refreshTableOfContentsWidget(editor, toc));
		}
	}
}

export function refreshTableOfContentsWidget(editor: Editor, tocElement: model.Element): void {
	const viewElement = editor.editing.mapper.toViewElement(tocElement);
	if (!viewElement) return;
	const listElement = findDescendant(viewElement, 'ol');
	if (!listElement) return;

	const entries = collectTocEntries(editor, tocElement);
	renderEditingListView(editor, listElement, entries);
}

function visitForToc(element: model.Element, callback: (element: model.Element) => void): void {
	if (element.name === TABLE_OF_CONTENTS_MODEL) {
		callback(element);
		return;
	}
	for (const child of element.getChildren()) {
		if (child instanceof model.Element) visitForToc(child, callback);
	}
}

function findDescendant(root: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of root.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const nested = findDescendant(child, name);
		if (nested) return nested;
	}
	return null;
}

function renderEditingListView(editor: Editor, listElement: view.ViewElement, entries: readonly OutlineEntry[]): void {
	editor.editing.view.change(writer => {
		clearViewChildren(writer, listElement);

		if (entries.length === 0) {
			const empty = writer.createContainerElement('li');
			writer.setAttribute(empty, 'class', `${ITEM_CLASS} ${ITEM_CLASS}--empty`);
			writer.append(empty, writer.createText(editor.t('No headings')));
			writer.append(listElement, empty);
			return;
		}

		appendNestedListItemsInView(writer, listElement, entries, editor.t('Untitled'));
	});
}

function clearViewChildren(writer: view.ViewWriter, element: view.ViewElement): void {
	writer.remove([...element.getChildren()]);
}

export { appendNestedListItems } from './toclist.js';
