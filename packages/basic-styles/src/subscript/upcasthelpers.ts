// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';

type UpcastResult = conversion.UpcastResult;

/**
 * Apply `subscript: true` to every text leaf in an upcast subtree (in place).
 *
 * Subscript and superscript are mutually exclusive. If a child already carries
 * `superscript` (for example from an inner `<sup>`), the child keeps that more
 * specific baseline state and the outer `<sub>` is ignored for that leaf.
 */
export function applySubscriptToChildren(children: UpcastResult[]): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs = child.attributes ?? {};
			if (attrs.code === true || attrs.superscript === true) continue;
			const { subscript: _oldSubscript, ...rest } = attrs;
			void _oldSubscript;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { subscript: true, ...rest },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applySubscriptToChildren(child.children);
		}
	}
	return children;
}
