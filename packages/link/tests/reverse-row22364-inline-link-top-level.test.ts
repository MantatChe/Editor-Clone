// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 22364 / quill#3344 top-level inline link import', () => {
	it('keeps text and a following top-level link in the same paragraph', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);

		editor.setData('Detecting link: <a href="https://example.com">example</a>');

		expect(editor.getData()).toContain('<p>Detecting link: <a href="https://example.com"');
		expect(editor.getData()).toContain('>example</a></p>');
		expect(editor.getData()).not.toContain('</p><p><a');
		await editor.destroy();
	});
});
