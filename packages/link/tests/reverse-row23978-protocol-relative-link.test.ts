// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { LinkEditing, normalizeLinkHref } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 23978 / tinymce#1220 protocol-relative links', () => {
	it('preserves leading double slash hrefs without rewriting or dropping them', async () => {
		const href = '//something/mypage.htm';
		expect(normalizeLinkHref(href)).toBe(href);

		const editor = await TestEditor.create({}, [LinkEditing]);
		editor.setData(`<p><a href="${href}">protocol relative</a></p>`);

		expect(editor.getData()).toContain('href="//something/mypage.htm"');
		expect(editor.getData()).not.toContain('href="http://something/mypage.htm"');
		await editor.destroy();
	});
});
