// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';

type UpcastResult = conversion.UpcastResult;

/**
 * Apply `underline: true` to every text leaf in an upcast subtree (in place).
 *
 * The `underline` key is deliberately inserted before existing inline
 * attributes so data downcast keeps underline outside already-materialized
 * bold/italic wrappers.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-u-element
 */
export function applyUnderlineToChildren(children: UpcastResult[]): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs = child.attributes ?? {};
			if (attrs.code === true) continue;
			const { underline: _oldUnderline, ...rest } = attrs;
			void _oldUnderline;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { underline: true, ...rest },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applyUnderlineToChildren(child.children);
		}
	}
	return children;
}

/**
 * Returns true when a CSS `text-decoration` value denotes underline.
 *
 * Compound declarations such as `text-decoration: line-through underline`
 * carry independent decoration-line tokens. Underline must be detected even
 * when another decoration is present so users can toggle only the underline
 * part without losing the rest of the formatting.
 *
 * @see https://www.w3.org/TR/css-text-decor-4/#text-decoration-line-property
 */
export function isUnderlineTextDecoration(style: string): boolean {
	const match = /text-decoration(?:-line)?\s*:\s*([^;]+)/i.exec(style);
	if (!match) return false;
	const value = match[1]!.trim().toLowerCase();
	return /\bunderline\b/.test(value);
}
