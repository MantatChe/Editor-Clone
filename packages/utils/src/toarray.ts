// SPDX-License-Identifier: MIT

/**
 * Strings are intentionally NOT decomposed into character arrays — that footgun
 * has bitten more than one ReferenceEditor contributor. If you need that, call
 * `Array.from(str)` explicitly.
 */
export function toArray<T>(input: T | Iterable<T> | null | undefined): T[] {
	if (input == null) return [];
	if (typeof input === 'string') return [input as T];
	if (typeof input === 'object' && Symbol.iterator in (input as object)) {
		return [...(input as Iterable<T>)];
	}
	return [input as T];
}
