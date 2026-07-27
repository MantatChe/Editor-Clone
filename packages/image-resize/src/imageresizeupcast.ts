// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { view } from '@editor-clone/engine';
import { IMAGE_BLOCK, IMAGE_INLINE, readImageSourceAttributes } from '@editor-clone/image';
import { priorities } from '@editor-clone/utils';
import { IMAGE_HEIGHT, IMAGE_WIDTH } from './constants.js';
import { findImgViewElement } from './imageresizeutils.js';
import { readImageHeightFromViewElement, readImageWidthFromViewElement } from './imageresizestyle.js';

function hasFigcaption(element: view.ViewElement): boolean {
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewElement && child.name === 'figcaption') return true;
	}
	return false;
}

function readImageAttributesWithResizeDimensions(
	img: view.ViewElement,
	widthSource: view.ViewElement = img,
): Record<string, unknown> | null {
	const attrs = readImageSourceAttributes(img);
	if (!attrs) return null;
	const width = readImageWidthFromViewElement(widthSource) ?? readImageWidthFromViewElement(img);
	if (width) attrs[IMAGE_WIDTH] = width;
	const height = readImageHeightFromViewElement(img);
	if (height) attrs[IMAGE_HEIGHT] = height;
	return attrs;
}

/** Upcasts pasted width when ImageResize is loaded (schema + handler live in this package). */
export function registerImageWidthUpcast(editor: Editor): void {
	editor.conversion.upcast.onElement(
		'figure',
		({ element, consumable }) => {
			if (hasFigcaption(element)) return null;
			const img = findImgViewElement(element);
			const attrs = img ? readImageAttributesWithResizeDimensions(img, element) : null;
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			if (img) consumable.consume(img, 'name');
			return { name: IMAGE_BLOCK, attributes: attrs, children: [] };
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'img',
		({ element, consumable }) => {
			const attrs = readImageAttributesWithResizeDimensions(element);
			if (!attrs) return null;
			if (!consumable.consume(element, 'name')) return null;
			return { name: IMAGE_INLINE, attributes: attrs };
		},
		priorities.highest,
	);
}
