// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { LinkEditing, normalizeLinkHref } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 21970 / slab/quill#2876 beacon links', () => {
	it('preserves beacon:// links like other safe custom app links', async () => {
		expect(normalizeLinkHref('beacon://xxx')).toBe('beacon://xxx');

		const editor = await TestEditor.create({}, [LinkEditing]);
		editor.setData('<p><a href="beacon://xxx">Beacon</a></p>');

		expect(editor.getData()).toContain('href="beacon://xxx"');
		await editor.destroy();
	});
});
