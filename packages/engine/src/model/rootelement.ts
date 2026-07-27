// SPDX-License-Identifier: MIT

import { Element } from './element.js';
import type { Document } from './document.js';

/**
 * Top-level element attached to a {@link Document}. Distinguished from a regular
 * Element by its `rootName` (Document keys roots by this name) and by the fact
 * that `document` is always non-null (the back-reference is set when the root is
 * created via `Document.createRoot`).
 */
export class RootElement extends Element {
	readonly rootName: string;
	private readonly _document: Document;

	constructor(document: Document, name: string, rootName: string) {
		super(name);
		this._document = document;
		this.rootName = rootName;
	}

	override get document(): Document {
		return this._document;
	}

	override toJSON(): unknown {
		const base = super.toJSON() as Record<string, unknown>;
		return { ...base, rootName: this.rootName };
	}
}
