// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewElement from './element.js';

/**
 * An opaque view element that wraps a live DOM node provided by an external
 * source. The renderer inserts the node as-is and never reconciles it.
 *
 * Used for embedded content such as `<video>`, `<audio>`, `<iframe>`, or
 * custom widgets that manage their own DOM.
 */
export default class RawElement extends ViewElement {
	/**
	 * The live DOM node that this view element represents.
	 *
	 * @internal
	 */
	_domValue: Node | null = null;

	constructor(document: ViewDocument | null, name: string) {
		super(document, name);
	}

	override get type(): number {
		return 7;
	}
}
