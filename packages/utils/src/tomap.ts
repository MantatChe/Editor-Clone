// SPDX-License-Identifier: MIT

export function toMap<K, V>(input: Map<K, V> | Record<string, V> | Iterable<[K, V]> | null | undefined): Map<K, V> {
	if (!input) return new Map();
	if (input instanceof Map) return new Map(input);
	if (typeof input === 'object' && Symbol.iterator in input) {
		return new Map(input as Iterable<[K, V]>);
	}
	return new Map(Object.entries(input as Record<string, V>) as [K, V][]);
}
