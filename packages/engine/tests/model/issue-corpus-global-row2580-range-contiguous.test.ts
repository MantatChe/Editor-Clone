// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Document, Element, Position, Range, Text } from '../../src/model/index.js';

describe('issue corpus global row 2580 / reference-editor#3890', () => {
	it('treats a contiguous boundary-touching range as contained', () => {
		const doc = new Document();
		const root = doc.createRoot();
		const paragraph = new Element('paragraph', undefined, [new Text('abcde')]);
		root._insertChild(0, paragraph);

		const fullRange = Range.createIn(paragraph);
		const contiguous = new Range(new Position(root, [0, 0]), new Position(root, [0, 5]));

		expect(fullRange.containsRange(contiguous)).toBe(true);
		expect(fullRange.containsRange(contiguous, true)).toBe(true);
	});
});
