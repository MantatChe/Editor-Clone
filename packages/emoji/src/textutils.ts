// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export function collectTextBeforePosition(position: model.Position): string | null {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return null;
	let out = '';
	for (const child of parent.getChildren()) {
		const childStart = child.startOffset ?? 0;
		if (childStart >= position.offset) break;
		if (child instanceof model.Text) {
			const take = Math.min(child.data.length, Math.max(0, position.offset - childStart));
			out += child.data.slice(0, take);
		}
	}
	return out;
}
