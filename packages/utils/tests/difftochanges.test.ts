// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { diffToChanges } from '../src/index.js';

describe('diffToChanges', () => {
	it('row 12706 / reference-editor#13579: exports diffToChanges from utils and groups splice-like changes', () => {
		const changes = diffToChanges(
			['equal', 'delete', 'delete', 'insert', 'insert', 'equal'],
			['a', 'X', 'Y', 'd'],
		);

		expect(changes).toEqual([
			{ type: 'delete', index: 1, howMany: 2 },
			{ type: 'insert', index: 1, values: ['X', 'Y'] },
		]);
	});

	it('throws when insert operations do not have matching output values', () => {
		expect(() => diffToChanges(['insert'], [])).toThrow(RangeError);
	});
});
