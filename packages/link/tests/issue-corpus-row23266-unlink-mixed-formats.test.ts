// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { ColorEditing } from '../../color/src/index.js';
import { LinkEditing } from '../src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 23266 / quill#4654', () => {
	it('removes a link across adjacent differently formatted text runs', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p><span style="color:red"><a href="https://example.test">co</a></span><span style="color:blue"><a href="https://example.test">lored</a></span></p>' },
			[Paragraph, LinkEditing, ColorEditing],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 1)));

		editor.execute('unlink');

		expect(editor.getData()).not.toContain('href=');
		expect(editor.getData()).toContain('color: red');
		expect(editor.getData()).toContain('color: blue');
		await editor.destroy();
	});
});
