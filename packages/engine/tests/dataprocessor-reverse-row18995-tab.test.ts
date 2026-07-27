// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import HtmlDataProcessor from '../src/dataprocessor/htmldataprocessor.js';

describe('issue 18995 / leading tab in a block', () => {
	it('preserves a tab at the beginning of a paragraph through the HTML data processor', () => {
		const processor = new HtmlDataProcessor();
		const view = processor.toView('<p>\tFoo bar</p>');

		expect(processor.toData(view)).toBe('<p>\tFoo bar</p>');
	});
});
