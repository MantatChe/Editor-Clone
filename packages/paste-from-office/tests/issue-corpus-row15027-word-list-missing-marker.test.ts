// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { reconstructMsoLists } from '../src/index.js';

describe('issue corpus row 15027 / reference-editor#17390', () => {
	it('does not throw when a Word list paragraph has no list marker span', () => {
		const wordHtml =
			'<p style="mso-list:l0 level1 lfo1">First item</p>' +
			'<p style="mso-list:l0 level1 lfo1">Second item</p>';

		expect(() => reconstructMsoLists(wordHtml)).not.toThrow();
		expect(reconstructMsoLists(wordHtml)).toContain('<ol>');
		expect(reconstructMsoLists(wordHtml)).toContain('<li>First item</li>');
		expect(reconstructMsoLists(wordHtml)).toContain('<li>Second item</li>');
	});
});
