// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewElement from './element.js';

/**
 * A self-closing (void) inline view element. Rendered as a single HTML tag
 * with no children, e.g. `<br>`, `<img>`, `<hr>`.
 */
export default class EmptyElement extends ViewElement {
	constructor(document: ViewDocument | null, name: string) {
		super(document, name);
	}

	override get type(): number {
		return 5;
	}
}
