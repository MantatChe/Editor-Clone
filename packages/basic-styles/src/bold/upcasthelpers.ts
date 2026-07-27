// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';

type UpcastResult = conversion.UpcastResult;

/**
 * Apply `bold: true` to every text leaf in an upcast subtree (in place).
 *
 * @see https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-strong-element
 */
export function applyBoldToChildren(children: UpcastResult[]): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs = child.attributes ?? {};
			if (attrs.bold === false) continue;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: attrs.code === true ? attrs : { ...attrs, bold: true },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applyBoldToChildren(child.children);
		}
	}
	return children;
}

/**
 * Returns true for an explicit CSS weight that cancels bold formatting.
 *
 * A normal-weight span may occur inside a strong element. The explicit
 * reset must survive until the outer strong converter has finished walking
 * its children; otherwise the inherited bold attribute is reapplied.
 */
export function isNormalFontWeight(style: string): boolean {
	const match = /font-weight\s*:\s*([^;]+)/i.exec(style);
	if (!match) return false;
	const value = match[1]!.trim().toLowerCase();
	if (value === 'normal') return true;
	const numeric = Number.parseInt(value, 10);
	return Number.isFinite(numeric) && numeric >= 100 && numeric <= 500;
}

/**
 * Returns true when a CSS `font-weight` value denotes bold per CSS Fonts.
 *
 * @see https://www.w3.org/TR/css-fonts-4/#font-weight-prop
 */
export function isBoldFontWeight(style: string): boolean {
	const match = /font-weight\s*:\s*([^;]+)/i.exec(style);
	if (!match) return false;
	const value = match[1]!.trim().toLowerCase();
	if (value === 'bold' || value === 'bolder') return true;
	const numeric = Number.parseInt(value, 10);
	return Number.isFinite(numeric) && numeric >= 600;
}
