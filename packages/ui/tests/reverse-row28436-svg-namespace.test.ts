// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ADMONITION_ICON_SVG } from '../../admonition/src/admonitionicon.js';
import { DETAILS_ICON_SVG } from '../../details/src/detailsicon.js';

describe('reverse row 28436 / tinymce#6568 SVG icon XHTML namespaces', () => {
	it('serializable toolbar SVG icon markup includes an explicit SVG namespace', () => {
		for (const icon of [ADMONITION_ICON_SVG, DETAILS_ICON_SVG]) {
			expect(icon).toMatch(/^<svg\b[^>]*\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
		}
	});
});
