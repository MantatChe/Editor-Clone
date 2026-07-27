// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';

type UpcastResult = conversion.UpcastResult;

/**
 * Apply `strikethrough: true` to every text leaf in an upcast subtree (in place).
 *
 * The `strikethrough` key is inserted before existing inline attributes so data
 * downcast keeps the strike wrapper outside already-materialized inline styles.
 */
export function applyStrikethroughToChildren(children: UpcastResult[]): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs = child.attributes ?? {};
			if (attrs.code === true) continue;
			const { strikethrough: _oldStrikethrough, ...rest } = attrs;
			void _oldStrikethrough;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { strikethrough: true, ...rest },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applyStrikethroughToChildren(child.children);
		}
	}
	return children;
}

/**
 * Returns true when a CSS `text-decoration` value denotes line-through.
 *
 * Compound declarations such as `text-decoration: line-through underline`
 * carry independent decoration-line tokens. Strikethrough must be detected even
 * when another decoration is present so users can toggle only the line-through
 * part without losing the rest of the formatting.
 */
export function isLineThroughTextDecoration(style: string): boolean {
	const match = /text-decoration(?:-line)?\s*:\s*([^;]+)/i.exec(style);
	if (!match) return false;
	const value = match[1]!.trim().toLowerCase();
	return /\bline-through\b/.test(value);
}
