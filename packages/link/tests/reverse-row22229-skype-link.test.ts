// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { LinkEditing, normalizeLinkHref } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 22229 / slab/quill#3178 skype links', () => {
	it('preserves skype: links like other safe communication links', async () => {
		expect(normalizeLinkHref('skype:marc_godard')).toBe('skype:marc_godard');
		expect(normalizeLinkHref('skype:marc_godard?call')).toBe('skype:marc_godard?call');

		const editor = await TestEditor.create({}, [LinkEditing]);
		editor.setData('<p><a href="skype:marc_godard">Skype</a></p>');

		expect(editor.getData()).toContain('href="skype:marc_godard"');
		await editor.destroy();
	});
});
