// SPDX-License-Identifier: MIT

import { model, view } from '@editor-clone/engine';
import { IMAGE_BLOCK } from '../constants.js';

export function findSelectedBlockImage(document: model.Document): model.Element | null {
	const selection = document.selection;
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element) {
		if (selected.name === IMAGE_BLOCK) return selected;
		if (selected.name === 'imageCaption') {
			const parent = selected.parent;
			return parent instanceof model.Element && parent.name === IMAGE_BLOCK ? parent : null;
		}
	}

	const position = selection.getFirstPosition();
	if (!position) return null;

	let parent: model.Node | model.DocumentFragment | null = position.parent;
	while (parent) {
		if (parent instanceof model.Element && parent.name === IMAGE_BLOCK) return parent;
		if (parent instanceof model.Element && parent.name === 'imageCaption') {
			const image = parent.parent;
			if (image instanceof model.Element && image.name === IMAGE_BLOCK) return image;
		}
		parent = parent.parent;
	}

	const nodeAfter = position.nodeAfter;
	if (nodeAfter instanceof model.Element && nodeAfter.name === IMAGE_BLOCK) return nodeAfter;
	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Element && nodeBefore.name === IMAGE_BLOCK) return nodeBefore;
	return null;
}

export function findBlockImageImg(figure: view.ViewElement): view.ViewElement | null {
	for (const child of figure.getChildren()) {
		if (child instanceof view.ViewElement && child.name === 'img') return child;
		if (child instanceof view.ViewElement && child.name === 'a') {
			for (const inner of child.getChildren()) {
				if (inner instanceof view.ViewElement && inner.name === 'img') return inner;
			}
		}
	}
	return null;
}

export function findLinkElementInFigure(figure: view.ViewElement): view.ViewElement | null {
	for (const child of figure.getChildren()) {
		if (child instanceof view.ViewElement && child.name === 'a') return child;
	}
	return null;
}

function readDomConverter(editingView: unknown): view.DomConverter | null {
	const renderer = (
		editingView as { _getRenderer?: () => { readonly domConverter: view.DomConverter } | null }
	)._getRenderer?.();
	return renderer?.domConverter ?? null;
}

export function findBlockImageWidgetDom(
	editor: {
		readonly ui?: { readonly view?: { readonly editableView?: { readonly element: HTMLElement | null } } };
		readonly editing: {
			readonly mapper: { toViewElement(item: model.Element): view.ViewElement | null | undefined };
			readonly view: unknown;
		};
	},
	image: model.Element,
): HTMLElement | null {
	const viewWidget = editor.editing.mapper.toViewElement(image);
	if (!viewWidget) return null;
	const domConverter = readDomConverter(editor.editing.view);
	if (!domConverter) return null;
	const dom = domConverter.viewToDom(viewWidget);
	return dom instanceof HTMLElement ? dom : null;
}
