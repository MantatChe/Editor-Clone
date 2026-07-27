// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { normalizeOfficeHtml } from '../src/index.js';

describe('issue corpus row 14982 / reference-editor#17303', () => {
	it('does not leave an unreachable local image source when Word content also contains text', () => {
		const normalized = normalizeOfficeHtml(
			'<p class="MsoNormal">Fetch examples <img src="file:///C:/Temp/clip_image002.png" alt="example"> document</p>',
		);

		expect(normalized).toContain('Fetch examples');
		expect(normalized).toContain('document');
		expect(normalized).toContain('data-editor-local-image-unavailable="true"');
		expect(normalized).not.toContain('file:///');
	});
});
