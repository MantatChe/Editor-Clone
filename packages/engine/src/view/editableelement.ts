// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewElement from './element.js';

/**
 * The root editable region in the view tree. All text and element content
 * that the user can interact with lives under one `EditableElement`.
 *
 * During DOM reconciliation the renderer binds this node to a
 * `contenteditable` DOM element.
 */
export default class EditableElement extends ViewElement {
	/**
	 * Cached reference to the live contenteditable DOM element.
	 *
	 * @internal
	 */
	_domEditRoot: HTMLElement | null = null;

	constructor(document: ViewDocument | null, name = 'div') {
		super(document, name);
	}

	override get type(): number {
		return 8;
	}
}
