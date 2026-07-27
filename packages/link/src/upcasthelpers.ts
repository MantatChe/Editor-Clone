// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';
import { LINK_HREF } from './constants.js';
import type { LinkDecoratorSet } from './decorators/linkdecoratorconfig.js';

type UpcastResult = conversion.UpcastResult;

const GHS_HTML_OBJECT_MODEL = 'htmlObject';

export function applyLinkHrefToChildren(
	children: UpcastResult[],
	href: string,
	decorators: LinkDecoratorSet,
	manualSelection: Record<string, boolean>,
	extraAttributes: Record<string, unknown> = {},
): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs: Record<string, unknown> = { ...(child.attributes ?? {}), [LINK_HREF]: href, ...extraAttributes };
			for (const decorator of decorators.manual) {
				if (manualSelection[decorator.id] === true) attrs[decorator.modelAttribute] = true;
			}
			children[i] = { ...child, attributes: attrs };
			continue;
		}
		if ('name' in child) {
			if (child.children) {
				applyLinkHrefToChildren(child.children, href, decorators, manualSelection, extraAttributes);
			}
			// Object elements cannot carry inline text attributes, but object
			// features that explicitly opt into linked content still need the
			// href when they occur inside a mixed anchor.  In particular, a
			// pasted `<a>text<img>text</a>` must not drop the link from the
			// image merely because the anchor is not a single-image anchor.
			if (child.name === GHS_HTML_OBJECT_MODEL || child.name === 'image' || child.name === 'imageInline') {
				const attrs: Record<string, unknown> = { ...(child.attributes ?? {}), [LINK_HREF]: href, ...extraAttributes };
				for (const decorator of decorators.manual) {
					if (manualSelection[decorator.id] === true) attrs[decorator.modelAttribute] = true;
				}
				children[i] = { ...child, attributes: attrs };
			}
		}
	}
	return children;
}
