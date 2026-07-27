// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewElement from './element.js';

/**
 * A lightweight inline formatting element that carries an attribute key/value
 * pair. The renderer translates it into an inline DOM element such as
 * `<strong>`, `<em>`, or `<a>`.
 *
 * **Priority ordering**: when multiple AttributeElements wrap the same text
 * they are nested according to their `_priority` value (lower = outer).
 * Convention: `bold`=10, `italic`=20, `underline`=30, `link`=5.
 */
export default class AttributeElement extends ViewElement {
	/**
	 * Rendering priority. Lower numbers sit closer to the outside of the
	 * nesting — e.g. `link` (5) wraps `bold` (10) wraps `italic` (20).
	 *
	 * @internal
	 */
	_priority: number;

	/**
	 * Whether a writer may coalesce this wrapper with an adjacent equivalent
	 * wrapper. Disabled by default so integrations opt in deliberately.
	 *
	 * @internal
	 */
	_mergeSiblings = false;

	constructor(document: ViewDocument | null, name: string, priority: number) {
		super(document, name);
		this._priority = priority;
	}

	override get type(): number {
		return 4;
	}

	/** @internal */
	_setMergeSiblings(value: boolean): void {
		this._mergeSiblings = value;
	}

	/**
	 * Return whether another inline wrapper has the same rendering contract.
	 * Content-editability is compared as a normal attribute; it is not used as
	 * a blanket reason to reject an otherwise safe, explicitly enabled merge.
	 *
	 * @internal
	 */
	_isMergeCompatibleWith(other: AttributeElement): boolean {
		if (!this._mergeSiblings || !other._mergeSiblings) return false;
		if (this.name !== other.name || this._priority !== other._priority) return false;
		if (!sameEntries(this.getAttributes(), other.getAttributes())) return false;
		return sameValues(this._getUnsafeAttributesToRender(), other._getUnsafeAttributesToRender());
	}
}

function sameEntries(
	left: Iterable<[string, string]>,
	right: Iterable<[string, string]>,
): boolean {
	const leftEntries = [...left].sort(([a], [b]) => a.localeCompare(b));
	const rightEntries = [...right].sort(([a], [b]) => a.localeCompare(b));
	if (leftEntries.length !== rightEntries.length) return false;
	return leftEntries.every(
		([key, value], index) =>
			rightEntries[index]?.[0] === key && rightEntries[index]?.[1] === value,
	);
}

function sameValues(left: readonly string[], right: readonly string[]): boolean {
	return left.length === right.length && left.every((value, index) => value === right[index]);
}
