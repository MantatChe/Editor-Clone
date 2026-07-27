// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { htmlToMarkdown } from '../src/htmltomarkdown.js';

describe('reverse row 19251 / reference-editor#19251', () => {
	it('keeps trailing whitespace outside emphasis markers', () => {
		expect(htmlToMarkdown('<p><strong>test </strong></p>')).toBe('**test**');
	});
});
