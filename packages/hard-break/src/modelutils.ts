// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export function findAncestorByName(position: model.Position | null | undefined, name: string): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && current.name === name) return current;
		current = current.parent ?? null;
	}
	return null;
}
