// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { normalizeOfficeHtml } from '../src/index.js';

describe('reverse row 25292 / tinymce#2497 Word table bullet paste', () => {
	it('converts Word pseudo-list paragraphs nested inside table cells into semantic list items', () => {
		const normalized = normalizeOfficeHtml(
			'<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>' +
				'<table><tr><td><p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">' +
					'<span style="mso-list:Ignore">•<span>&nbsp;&nbsp;</span></span>Nested bullet' +
				'</p></td></tr></table>' +
				'</body></html>',
		);

		expect(normalized).toBe('<table><tbody><tr><td><ul><li>Nested bullet</li></ul></td></tr></tbody></table>');
		expect(normalized).not.toMatch(/MsoListParagraph|mso-list/i);
		expect(normalized).not.toContain('•&nbsp;');
	});
});
