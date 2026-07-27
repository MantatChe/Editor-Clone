// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { scrollModelElementIntoView } from '@editor-clone/document-outline';
import { TABLE_OF_CONTENTS_CLASS, TABLE_OF_CONTENTS_MODEL } from './constants.js';
import { collectTocEntries } from './tocentries.js';
import { ITEM_CLASS, TOC_ENTRY_INDEX_ATTR } from './toclist.js';

function readDomConverter(editingView: unknown): view.DomConverter | null {
	const renderer = (
		editingView as { _getRenderer?: () => { readonly domConverter: view.DomConverter } | null }
	)._getRenderer?.();
	return renderer?.domConverter ?? null;
}

/** Routes TOC list item clicks to heading navigation. */
export function setupTableOfContentsClickHandling(editor: Editor): void {
	editor.editing.view.on('click', (evt, event) => {
		const domTarget = (event as MouseEvent).target;
		if (!(domTarget instanceof HTMLElement)) return;

		const item = domTarget.closest(`li.${ITEM_CLASS}[${TOC_ENTRY_INDEX_ATTR}]`);
		if (!item) return;

		const nav = domTarget.closest(`nav.${TABLE_OF_CONTENTS_CLASS}, nav.editor-table-of-contents`);
		if (!nav) return;

		const domConverter = readDomConverter(editor.editing.view);
		if (!domConverter) return;

		const viewNav = domConverter.findCorrespondingViewNode(nav);
		if (!(viewNav instanceof view.ViewElement)) return;

		const modelToc = editor.editing.mapper.toModelElement(viewNav);
		if (!(modelToc instanceof model.Element) || modelToc.name !== TABLE_OF_CONTENTS_MODEL) return;

		const index = Number(item.getAttribute(TOC_ENTRY_INDEX_ATTR));
		if (!Number.isFinite(index)) return;

		const entries = collectTocEntries(editor, modelToc);
		const entry = entries[index];
		if (!entry) return;

		evt.stop();
		scrollModelElementIntoView(editor, entry.element);
	});
}
