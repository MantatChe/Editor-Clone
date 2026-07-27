// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { normalizeOfficeHtml } from '../src/index.js';

describe('reverse row 24393 / tinymce#1620 Outlook conditional comments', () => {
	it('keeps the non-VML fallback content while removing visible conditional markers', () => {
		const html = `
			<!--[if gte vml 1]>
			<v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f">
				<v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect" />
				<o:lock v:ext="edit" aspectratio="t" />
			</v:shapetype>
			<v:shape id="Dikdortgen_x0020_11" o:spid="_x0000_s1035" type="#_x0000_t75" alt="AA" href="http://192.168.1.5:5050/smartClick/Customer1.faces?keyValueCust=2985">
			</v:shape>
			<![endif]-->

			<![if !vml]>
			<span style="mso-ignore:vglayout">
				<a href="http://192.168.1.5:5050/smartClick/Customer1.faces?keyValueCust=2985"><img title="" src="images/mail/image001_71230.png" alt="AA" width="32" height="32" border="0" /></a>
			</span>
			<![endif]>`;

		const normalized = normalizeOfficeHtml(html);

		expect(normalized).toContain('alt="AA"');
		expect(normalized).toContain('Customer1.faces?keyValueCust=2985');
		expect(normalized).not.toMatch(/if !vml|endif|&lt;!/i);
		expect(normalized).not.toMatch(/<\/?v:/i);
	});
});
