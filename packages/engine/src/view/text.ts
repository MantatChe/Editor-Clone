// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewNode from './node.js';

/**
 * View tree counterpart of a model text node.
 *
 * Each `ViewText` exists within an {@link EditableElement} and maps directly
 * to a DOM `#text` node after {@link DomConverter.viewToDom}.
 */
export default class ViewText extends ViewNode {
	declare document: ViewDocument | null;

	private _data: string;

	/**
	 * During rendering, set to the live DOM `#text` node so subsequent
	 * `Renderer._syncText` calls can mutate the existing node in-place.
	 *
	 * @internal
	 */
	_domText: globalThis.Text | null = null;

	constructor(document: ViewDocument | null, data: string) {
		super();
		this.document = document;
		this._data = data;
	}

	get data(): string {
		return this._data;
	}

	override get type(): number {
		return 2;
	}

	override get offsetSize(): number {
		return this._data.length;
	}

	/** @internal Mutated by `ViewWriter.setTextData`. */
	_setData(data: string): void {
		this._data = data;
	}
}
