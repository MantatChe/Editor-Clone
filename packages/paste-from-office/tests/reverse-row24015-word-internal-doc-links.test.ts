// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { normalizeOfficeHtml } from '../src/index.js';

describe('reverse row 24015 / tinymce#1234 Word internal document links', () => {
	it('drops local file prefixes from Word internal links while preserving the target anchors', () => {
		const wordHtml = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>
<p class="MsoNormal"><a href="file:///C:/docs/source.doc#_Toc238571849">Chapter</a></p>
<p class="MsoNormal"><a name="_Toc238571849"></a>Target</p>
</body></html>`;

		const normalized = normalizeOfficeHtml(wordHtml);

		expect(normalized).toContain('href="#_Toc238571849"');
		expect(normalized).toContain('name="_Toc238571849"');
		expect(normalized).not.toContain('file:///');
	});
});
