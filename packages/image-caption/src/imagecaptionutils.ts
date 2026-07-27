// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { IMAGE_BLOCK } from '@editor-clone/image';
import { IMAGE_CAPTION } from './constants.js';

export function getCaption(image: model.Element): model.Element | null {
	for (const child of image.getChildren()) {
		if (child instanceof model.Element && child.name === IMAGE_CAPTION) return child;
	}
	return null;
}

export function findSelectedBlockImage(document: model.Document): model.Element | null {
	const selection = document.selection;
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element) {
		if (selected.name === IMAGE_BLOCK) return selected;
		if (selected.name === IMAGE_CAPTION) return getBlockImageFromCaption(selected);
	}

	const position = selection.getFirstPosition();
	if (!position) return null;

	let parent: model.Node | model.DocumentFragment | null = position.parent;
	while (parent) {
		if (parent instanceof model.Element && parent.name === IMAGE_BLOCK) return parent;
		if (parent instanceof model.Element && parent.name === IMAGE_CAPTION) {
			const image = getBlockImageFromCaption(parent);
			if (image) return image;
		}
		parent = parent.parent;
	}

	const nodeAfter = position.nodeAfter;
	if (nodeAfter instanceof model.Element && nodeAfter.name === IMAGE_BLOCK) return nodeAfter;
	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Element && nodeBefore.name === IMAGE_BLOCK) return nodeBefore;
	return null;
}

function getBlockImageFromCaption(caption: model.Element): model.Element | null {
	const parent = caption.parent;
	return parent instanceof model.Element && parent.name === IMAGE_BLOCK ? parent : null;
}
