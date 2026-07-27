// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewElement from './element.js';

/**
 * A view element whose DOM is entirely owned by a plugin. The engine
 * **never** touches the DOM subtree of a UIElement — no reconciliation,
 * no attribute sync, no child rendering.
 *
 * Typical uses: toolbar buttons, balloon panels, widget placeholders.
 */
export default class UIElement extends ViewElement {
	constructor(document: ViewDocument | null, name: string) {
		super(document, name);
	}

	override get type(): number {
		return 6;
	}
}
