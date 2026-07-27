// SPDX-License-Identifier: MIT

export const FIND_RESULT_PREFIX = 'findResult';

export function findResultMarkerName(index: number): string {
	return `${FIND_RESULT_PREFIX}:${index}`;
}

export function isFindResultMarker(name: string): boolean {
	return name.startsWith(`${FIND_RESULT_PREFIX}:`);
}
