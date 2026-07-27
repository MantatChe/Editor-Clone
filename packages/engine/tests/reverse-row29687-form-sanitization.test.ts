// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { HtmlDataProcessor } from '../src/dataprocessor/index.js';

describe('reverse row 29687 form sanitization boundary', () => {
	it('keeps forms blocked by default but preserves them after an explicit opt-in', () => {
		const html =
			'<form class="editcontent" action="https://example.test/save">' +
			'Input: <input class="editcontent" value="test"></form>';
		const defaultProcessor = new HtmlDataProcessor();
		expect(defaultProcessor.toData(defaultProcessor.toView(html))).toBe('');

		const optedInProcessor = new HtmlDataProcessor();
		optedInProcessor.allowFormElements();
		expect(optedInProcessor.toData(optedInProcessor.toView(html))).toBe(html);
	});
});
