// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';

type UpcastResult = conversion.UpcastResult;

/**
 * Apply `italic: true` to every text leaf in an upcast subtree (in place).
 *
 * The `italic` key is deliberately inserted before existing inline attributes.
 * Data downcast applies attributes in insertion order and the required
 * canonical combined output is `<em><strong>…</strong></em>`.
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-em-element
 */
export function applyItalicToChildren(children: UpcastResult[]): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs = child.attributes ?? {};
			if (attrs.code === true) continue;
			const { italic: _oldItalic, ...rest } = attrs;
			void _oldItalic;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { italic: true, ...rest },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applyItalicToChildren(child.children);
		}
	}
	return children;
}

/**
 * Returns true when a CSS `font-style` value denotes italic per CSS Fonts.
 *
 * P1-S01 intentionally accepts `italic` only. Oblique angles are left to a
 * future font-style slice if the product decides to preserve them distinctly.
 *
 * @see https://www.w3.org/TR/css-fonts-4/#font-style-prop
 */
export function isItalicFontStyle(style: string): boolean {
	const match = /font-style\s*:\s*([^;]+)/i.exec(style);
	if (!match) return false;
	const value = match[1]!.trim().toLowerCase();
	return value === 'italic' || value === 'oblique' || value.startsWith('oblique ');
}
