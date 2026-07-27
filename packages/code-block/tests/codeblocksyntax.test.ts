// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { tokenizeCodeSyntax, resolveHighlightLanguage } from '../src/syntax/tokens.js';

describe('code block syntax tokenization', () => {
	it('highlights supported JavaScript syntax through the public tokenizer', () => {
		const tokens = tokenizeCodeSyntax('javascript', 'const answer = 42;');

		expect(tokens).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ kind: 'keyword', start: 0, end: 5 }),
				expect.objectContaining({ kind: 'number', start: 15, end: 17 }),
			]),
		);
	});

	it('resolves common author-facing language aliases', () => {
		expect(resolveHighlightLanguage('js')).toBe('javascript');
		expect(resolveHighlightLanguage('ts')).toBe('typescript');
		expect(resolveHighlightLanguage('html')).toBe('markup');
		expect(resolveHighlightLanguage('shell')).toBe('bash');
		expect(resolveHighlightLanguage('sh')).toBe('bash');
		expect(resolveHighlightLanguage('py')).toBe('python');
	});

	it('keeps plaintext and unsupported languages as undecorated semantic code blocks', () => {
		expect(resolveHighlightLanguage('plaintext')).toBeNull();
		expect(resolveHighlightLanguage('rust')).toBeNull();
		expect(tokenizeCodeSyntax('plaintext', 'const answer = 42;')).toEqual([]);
		expect(tokenizeCodeSyntax('rust', 'fn main() {}')).toEqual([]);
	});
});
