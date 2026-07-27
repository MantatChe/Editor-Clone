// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { IMAGE_BLOCK, IMAGE_INLINE, type ImageModelName } from '@editor-clone/image';

const CLASS_TOKEN_RE = /^[A-Za-z0-9_-][A-Za-z0-9_:-]*$/;

export function normalizeClassList(value: unknown): string[] {
	const rawTokens = Array.isArray(value)
		? value.flatMap(item => (typeof item === 'string' ? item.split(/\s+/) : []))
		: typeof value === 'string'
			? value.split(/\s+/)
			: [];
	const out: string[] = [];
	const seen = new Set<string>();
	for (const raw of rawTokens) {
		const token = raw.trim();
		if (!token || !CLASS_TOKEN_RE.test(token) || seen.has(token)) continue;
		seen.add(token);
		out.push(token);
	}
	return out;
}

export function classesToString(classes: readonly string[]): string {
	return normalizeClassList([...classes]).join(' ');
}

export function replaceClasses(
	classString: unknown,
	classesToRemove: readonly string[],
	classesToAdd: readonly string[],
): string {
	const remove = new Set(normalizeClassList([...classesToRemove]));
	const tokens = normalizeClassList(classString).filter(cls => !remove.has(cls));
	const seen = new Set(tokens);
	for (const cls of normalizeClassList([...classesToAdd])) {
		if (seen.has(cls)) continue;
		seen.add(cls);
		tokens.push(cls);
	}
	return tokens.join(' ');
}

export function findSelectedBlockImage(document: model.Document): model.Element | null {
	const image = findSelectedImage(document);
	return image?.name === IMAGE_BLOCK ? image : null;
}

export function findSelectedImage(document: model.Document): model.Element | null {
	const selection = document.selection;
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element) {
		if (isImageModelName(selected.name)) return selected;
		if (selected.name === 'imageCaption') {
			const parent = selected.parent;
			return parent instanceof model.Element && parent.name === IMAGE_BLOCK ? parent : null;
		}
	}

	const position = selection.getFirstPosition();
	if (!position) return null;

	let parent: model.Node | model.DocumentFragment | null = position.parent;
	while (parent) {
		if (parent instanceof model.Element && isImageModelName(parent.name)) return parent;
		if (parent instanceof model.Element && parent.name === 'imageCaption') {
			const image = parent.parent;
			if (image instanceof model.Element && image.name === IMAGE_BLOCK) return image;
		}
		parent = parent.parent;
	}

	const nodeAfter = position.nodeAfter;
	if (nodeAfter instanceof model.Element && isImageModelName(nodeAfter.name)) return nodeAfter;
	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Element && isImageModelName(nodeBefore.name)) return nodeBefore;
	return null;
}

function isImageModelName(name: string): name is ImageModelName {
	return name === IMAGE_BLOCK || name === IMAGE_INLINE;
}
