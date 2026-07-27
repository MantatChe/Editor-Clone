// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { BOOKMARK_ID } from './constants.js';

export function normalizeBookmarkId(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	let id = value.trim().replace(/^#/, '').replace(/\s+/g, '-');
	id = id.replace(/[^A-Za-z0-9_-]/g, '');
	if (!id) return null;
	if (!/^[A-Za-z]/.test(id)) id = `b-${id}`;
	id = id.slice(0, 128);
	return /^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(id) ? id : null;
}

export function collectBookmarkIds(document: model.Document): string[] {
	const root = document.getRoot('main');
	if (!root) return [];
	const ids = new Set<string>();
	walk(root, node => {
		if (node instanceof model.Element) {
			const id = node.getAttribute(BOOKMARK_ID);
			if (typeof id === 'string' && id) ids.add(id);
		}
	});
	return [...ids].sort((a, b) => a.localeCompare(b));
}

function walk(parent: model.Element | model.DocumentFragment, visitor: (node: model.Node) => void): void {
	for (const child of parent.getChildren()) {
		visitor(child);
		if (child instanceof model.Element) walk(child, visitor);
	}
}
