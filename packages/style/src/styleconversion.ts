// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import type { StyleDefinition } from './styleconfig.js';
import { getMatchingDefinitionsForElement } from './styleconfig.js';
import { addClasses, normalizeClassList, removeClasses } from './styleutils.js';

export function readHtmlClassesFromViewElement(
	element: view.ViewElement,
	definitions: readonly StyleDefinition[],
): string | null {
	const classString = element.getAttribute('class') ?? '';
	const matches = getMatchingDefinitionsForElement(definitions, element.name, classString);
	if (matches.length === 0) return null;
	const classes = normalizeClassList(classString);
	return classes.length > 0 ? classes.join(' ') : null;
}

export function writeHtmlClassesToViewElement(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	oldValue: unknown,
	newValue: unknown,
): void {
	const oldClasses = normalizeClassList(oldValue);
	const newClasses = normalizeClassList(newValue);
	let className = element.getAttribute('class') ?? '';
	if (oldClasses.length > 0) className = removeClasses(className, oldClasses);
	if (newClasses.length > 0) className = addClasses(className, newClasses);
	if (className) writer.setAttribute(element, 'class', className);
	else writer.removeAttribute(element, 'class');
}
