// SPDX-License-Identifier: MIT

import type { conversion } from '@editor-clone/engine';
import { CODE_EXCLUSIVE_ATTRIBUTES } from './attributecompat.js';

type UpcastResult = conversion.UpcastResult;

/**
 * Apply `code: true` to every text leaf in an upcast subtree (in place).
 *
 * Inline code is exclusive in P1-S04: visual inline attributes such as bold,
 * italic, underline, and strikethrough are removed when text enters code.
 */
export function applyCodeToChildren(children: UpcastResult[]): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const attrs = { ...(child.attributes ?? {}) };
			for (const key of CODE_EXCLUSIVE_ATTRIBUTES) {
				delete attrs[key];
			}
			delete attrs.code;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { code: true, ...attrs },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applyCodeToChildren(child.children);
		}
	}
	return children;
}
