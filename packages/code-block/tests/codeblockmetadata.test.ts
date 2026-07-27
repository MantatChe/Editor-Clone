// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	countCodeLines,
	formatCodeBlockCopyText,
	normalizeCodeBlockLineNumbers,
	normalizeCodeBlockTitle,
} from '../src/metadata/codeblockmetadatautils.js';

describe('code block metadata helpers', () => {
	it('normalizes title and line-number metadata for data/model round-trips', () => {
		expect(normalizeCodeBlockTitle('  Runtime\tsetup\n ')).toBe('Runtime setup');
		expect(normalizeCodeBlockTitle('   ')).toBeNull();
		expect(normalizeCodeBlockLineNumbers(true)).toBe(true);
		expect(normalizeCodeBlockLineNumbers('true')).toBe(true);
		expect(normalizeCodeBlockLineNumbers('false')).toBe(false);
	});

	it('formats copy output as code-only by default and includes title when configured', () => {
		expect(formatCodeBlockCopyText('pnpm build\npnpm test', { title: 'Runtime setup' })).toBe(
			'pnpm build\npnpm test',
		);
		expect(
			formatCodeBlockCopyText('pnpm build\npnpm test', {
				title: 'Runtime setup',
				includeTitle: true,
			}),
		).toBe('Runtime setup\npnpm build\npnpm test');
	});

	it('counts code lines including trailing blank lines', () => {
		expect(countCodeLines('')).toBe(1);
		expect(countCodeLines('one')).toBe(1);
		expect(countCodeLines('one\ntwo\n')).toBe(3);
	});
});
