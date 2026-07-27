// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { normalizeOfficeHtml } from '../src/index.js';

describe('reverse row 24567 / tinymce#1793 Word support-list conditionals', () => {
	it('removes raw Word supportLists conditional blocks before reconstructing pasted list items', () => {
		const normalized = normalizeOfficeHtml(`
			<html xmlns:o="urn:schemas-microsoft-com:office:office">
			<body>
				<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span><![if !supportLists]>1.       <![endif]>This is number one.</p>
				<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.<span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span><![if !supportLists]>2.       <![endif]>This is number two.</p>
				<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">•<span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span><![if !supportLists]>•         <![endif]>This is a bullet.</p>
			</body></html>`);

		expect(normalized).toBe(
			'<ol><li>This is number one.</li><li>This is number two.</li></ol><ul><li>This is a bullet.</li></ul>',
		);
		expect(normalized).not.toMatch(/supportLists|<!\[endif\]|>\s*[12]\.\s*This|>\s*•\s*This/i);
	});
});
