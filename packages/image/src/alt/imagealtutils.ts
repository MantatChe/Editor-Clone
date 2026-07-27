// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { IMAGE_ALT, IMAGE_BLOCK, IMAGE_INLINE } from '../constants.js';
import { normalizeAltText } from '../imageutils.js';

export function isImageModelElement(element: model.Element): boolean {
	return element.name === IMAGE_BLOCK || element.name === IMAGE_INLINE;
}

export function findSelectedImage(document: model.Document): model.Element | null {
	const selection = document.selection;
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && isImageModelElement(selected)) return selected;

	const position = selection.getFirstPosition();
	if (!position) return null;

	let parent: model.Node | model.DocumentFragment | null = position.parent;
	while (parent) {
		if (parent instanceof model.Element && isImageModelElement(parent)) return parent;
		parent = parent.parent;
	}

	const nodeAfter = position.nodeAfter;
	if (nodeAfter instanceof model.Element && isImageModelElement(nodeAfter)) return nodeAfter;
	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Element && isImageModelElement(nodeBefore)) return nodeBefore;
	return null;
}

export function readImageAltValue(image: model.Element): string {
	return normalizeAltText(image.getAttribute(IMAGE_ALT)) ?? '';
}

export function isMissingAltText(image: model.Element): boolean {
	return readImageAltValue(image).length === 0;
}
