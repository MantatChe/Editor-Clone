// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { MEDIA_EMBED_MODEL } from '../constants.js';

export function normalizeClassList(value: unknown): string[] {
	if (typeof value !== 'string') return [];
	return value
		.split(/\s+/)
		.map(token => token.trim())
		.filter(Boolean);
}

export function classesToString(classes: readonly string[]): string {
	return classes.filter(Boolean).join(' ');
}

export function replaceClasses(
	currentClassValue: unknown,
	managedClasses: readonly string[],
	nextClasses: readonly string[],
): string {
	const managed = new Set(managedClasses);
	const next = new Set(nextClasses.filter(Boolean));
	const result: string[] = [];
	const seen = new Set<string>();

	for (const token of normalizeClassList(currentClassValue)) {
		if (managed.has(token)) continue;
		if (seen.has(token)) continue;
		seen.add(token);
		result.push(token);
	}

	for (const token of next) {
		if (seen.has(token)) continue;
		seen.add(token);
		result.push(token);
	}

	return classesToString(result);
}

export function isMediaEmbedModelElement(element: model.Element): boolean {
	return element.name === MEDIA_EMBED_MODEL;
}

export function findSelectedMediaEmbed(document: model.Document): model.Element | null {
	const selection = document.selection;
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && isMediaEmbedModelElement(selected)) return selected;

	const position = selection.getFirstPosition();
	if (!position) return null;
	if (position.parent instanceof model.Element && isMediaEmbedModelElement(position.parent)) {
		return position.parent;
	}
	const nodeAfter = position.nodeAfter;
	if (nodeAfter instanceof model.Element && isMediaEmbedModelElement(nodeAfter)) return nodeAfter;
	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Element && isMediaEmbedModelElement(nodeBefore)) return nodeBefore;
	return null;
}
