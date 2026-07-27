// SPDX-License-Identifier: MIT

export type DiffAction = 'equal' | 'insert' | 'delete';

export interface DiffInsertChange<T> {
	readonly type: 'insert';
	readonly index: number;
	readonly values: readonly T[];
}

export interface DiffDeleteChange {
	readonly type: 'delete';
	readonly index: number;
	readonly howMany: number;
}

export type DiffChange<T> = DiffInsertChange<T> | DiffDeleteChange;

/**
 * Converts a compact operation-level diff into splice-like changes.
 *
 * `index` is the position where the change should be applied to the current
 * sequence after applying all previous changes. Inserted values are read from
 * the target/output sequence at positions covered by `insert` operations.
 */
export function diffToChanges<T>(
	diff: readonly DiffAction[],
	output: readonly T[] = [],
): Array<DiffChange<T>> {
	const changes: Array<DiffChange<T>> = [];
	let index = 0;
	let outputIndex = 0;

	for (const action of diff) {
		if (action === 'equal') {
			index++;
			outputIndex++;
			continue;
		}

		if (action === 'delete') {
			const previous = changes[changes.length - 1];
			if (previous?.type === 'delete' && previous.index === index) {
				changes[changes.length - 1] = { ...previous, howMany: previous.howMany + 1 };
			} else {
				changes.push({ type: 'delete', index, howMany: 1 });
			}
			continue;
		}

		if (action === 'insert') {
			if (outputIndex >= output.length) {
				throw new RangeError('diffToChanges() received more insert operations than output values.');
			}
			const value = output[outputIndex++]!;
			const previous = changes[changes.length - 1];
			if (previous?.type === 'insert' && previous.index + previous.values.length === index) {
				changes[changes.length - 1] = { ...previous, values: [...previous.values, value] };
			} else {
				changes.push({ type: 'insert', index, values: [value] });
			}
			index++;
			continue;
		}

		throw new TypeError(`diffToChanges() cannot convert unknown diff action: ${String(action)}`);
	}

	return changes;
}
