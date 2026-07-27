// SPDX-License-Identifier: MIT

import type ViewElement from './element.js';

type StyleAttributeWriter = {
	setAttribute(element: ViewElement, key: string, value: string): void;
	removeAttribute(element: ViewElement, key: string): void;
};

/**
 * Apply a merged inline `style` string on a view element.
 * Empty/whitespace-only values remove the attribute so data export never emits `style=""`.
 */
export function setMergedStyleAttribute(writer: StyleAttributeWriter, element: ViewElement, style: string): void {
	const trimmed = style.trim();
	if (trimmed) writer.setAttribute(element, 'style', trimmed);
	else writer.removeAttribute(element, 'style');
}
