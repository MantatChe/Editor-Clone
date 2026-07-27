// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { htmlToMarkdown, parseMarkdownToHtml } from '../src/index.js';

describe('Issue corpus row 8917 / reference-editor#8149', () => {
	it('preserves multiple consecutive blank lines through Markdown round-trip', () => {
		const source = 'first\n\n\n\nsecond';
		const html = parseMarkdownToHtml(source);
		const output = htmlToMarkdown(html);

		expect(output).toBe(source);
	});
});
