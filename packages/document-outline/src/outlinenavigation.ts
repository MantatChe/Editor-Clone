// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';

function readDomConverter(editingView: unknown): view.DomConverter | null {
	const renderer = (
		editingView as { _getRenderer?: () => { readonly domConverter: view.DomConverter } | null }
	)._getRenderer?.();
	return renderer?.domConverter ?? null;
}

/** Scroll the editing view to a model element and place the caret at its start. */
export function scrollModelElementIntoView(editor: Editor, element: model.Element): void {
	const viewElement = editor.editing.mapper.toViewElement(element);
	const domConverter = readDomConverter(editor.editing.view);
	if (viewElement && domConverter) {
		const dom = domConverter.viewToDom(viewElement);
		if (dom instanceof HTMLElement) {
			dom.scrollIntoView({ behavior: 'smooth', block: 'start' });
		}
	}

	editor.model.change(writer => {
		writer.setSelection({ node: element, offset: 0 });
	});
}
