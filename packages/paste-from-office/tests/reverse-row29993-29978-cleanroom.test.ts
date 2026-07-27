// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { normalizeOfficeHtml } from '../src/index.js';

describe('reverse worker rows 29993 and 29978 clean-room Office normalization', () => {
	it('row 29993 collapses redundant nested inline style spans instead of amplifying pasted content', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal"><span style="color:red"><span style="color:red;font-size:14pt">Styled</span></span></p>',
		);

		expect(normalized).toBe(
			'<p class="MsoNormal"><span style="color:red;font-size:14pt">Styled</span></p>',
		);
		expect(normalized).not.toContain('<span style="color:red"><span');
	});

	it('row 29978 converts relative legacy font sizes from the HTML base size', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal"><font size="+1">Large</font><font size="-1">Small</font><font size="4">Also large</font></p>',
		);

		expect(normalized).toBe(
			'<p class="MsoNormal"><span style="font-size:large">Large</span><span style="font-size:small">Small</span><span style="font-size:large">Also large</span></p>',
		);
		expect(normalized).not.toContain('<font');
	});
});
