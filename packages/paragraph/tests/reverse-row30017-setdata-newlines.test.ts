// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { HardBreak } from '../../hard-break/src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 30017 / tinymce#10738 setData newline conversion', () => {
	it('converts plain-text newlines to hard breaks when explicitly requested', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HardBreak]);

		editor.setData('Line 1\nLine 2\nLine 3', { convertNewlinesToBr: true });

		expect(editor.getData()).toBe('<p>Line 1<br>Line 2<br>Line 3</p>');
		await editor.destroy();
	});

	it('escapes plain-text markup while converting newlines', async () => {
		const editor = await TestEditor.create({}, [Paragraph, HardBreak]);

		editor.setData('<script>alert(1)</script>\nA & B', { convertNewlinesToBr: true });

		expect(editor.getData()).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;<br>A &amp; B</p>');
		await editor.destroy();
	});
});
