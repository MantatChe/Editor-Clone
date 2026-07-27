// SPDX-License-Identifier: MIT

import type { Text } from './text.js';
import type { NodeParent } from './node.js';

/**
 * A read-only view over a substring of a {@link Text} node.
 *
 * Used by Range walkers and Conversion to address fragments of text without
 * forcing the engine to split Text nodes.
 */
export class TextProxy {
	readonly textNode: Text;
	readonly offsetInText: number;
	readonly data: string;

	constructor(textNode: Text, offsetInText: number, length: number) {
		if (offsetInText < 0 || length < 0 || offsetInText + length > textNode.data.length) {
			throw new RangeError('TextProxy: substring out of bounds');
		}
		this.textNode = textNode;
		this.offsetInText = offsetInText;
		this.data = textNode.data.substr(offsetInText, length);
	}

	get offsetSize(): number {
		return this.data.length;
	}

	get parent(): NodeParent | null {
		return this.textNode.parent;
	}

	getAttribute(key: string): unknown {
		return this.textNode.getAttribute(key);
	}

	hasAttribute(key: string): boolean {
		return this.textNode.hasAttribute(key);
	}

	getAttributes(): IterableIterator<[string, unknown]> {
		return this.textNode.getAttributes();
	}
}
