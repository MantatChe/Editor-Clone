// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';

type UpcastResult = conversion.UpcastResult;

/**
 * Apply `superscript: true` to every text leaf in an upcast subtree (in place).
 *
 * Subscript and superscript are mutually exclusive. If a child already carries
 * `subscript` (for example from an inner `<sub>`), the child keeps that more
 * specific baseline state and the outer `<sup>` is ignored for that leaf.
 */
export function applySuperscriptToChildren(children: UpcastResult[]): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs = child.attributes ?? {};
			if (attrs.code === true || attrs.subscript === true) continue;
			const { superscript: _oldSuperscript, ...rest } = attrs;
			void _oldSuperscript;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { superscript: true, ...rest },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applySuperscriptToChildren(child.children);
		}
	}
	return children;
}
