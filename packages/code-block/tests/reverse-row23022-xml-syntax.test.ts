// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DEFAULT_CODE_BLOCK_LANGUAGES } from '../src/codeblockconfig.js';
import { resolveHighlightLanguage, tokenizeCodeSyntax } from '../src/syntax/tokens.js';

describe('reverse row 23022 / slab/quill#4283 XML code block syntax highlighting', () => {
	it('treats XML as a first-class markup language instead of leaving it undecorated', () => {
		const xml = '<tag attr>value</tag>';
		const tokens = tokenizeCodeSyntax('xml', xml);
		const tokenTexts = tokens.map(token => ({ kind: token.kind, text: xml.slice(token.start, token.end) }));

		expect(resolveHighlightLanguage('xml')).toBe('markup');
		expect(DEFAULT_CODE_BLOCK_LANGUAGES).toEqual(
			expect.arrayContaining([expect.objectContaining({ language: 'xml', label: 'XML' })]),
		);
		expect(tokenTexts).toEqual(
			expect.arrayContaining([
				{ kind: 'keyword', text: '<tag' },
				{ kind: 'property', text: 'attr' },
				{ kind: 'keyword', text: '</tag' },
			]),
		);
	});
});
