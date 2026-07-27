// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewElement from './element.js';

/**
 * A view element that renders a pair of opening and closing DOM tags and can
 * contain children. This is the common-case element for structural nodes such
 * as `<p>`, `<blockquote>`, `<li>`, etc.
 */
export default class ContainerElement extends ViewElement {
	constructor(document: ViewDocument | null, name: string, attributes?: Record<string, unknown>) {
		super(document, name);
		if (attributes) {
			for (const [key, value] of Object.entries(attributes)) {
				this._setAttribute(key, value);
			}
		}
	}

	override get type(): number {
		return 3;
	}
}
