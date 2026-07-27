// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkEditing } from '../src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 22229 / quill#3178', () => {
	it('preserves skype URI links instead of rewriting them to about:blank', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Call me</p>' }, [Paragraph, LinkEditing]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 7)));
		});

		editor.execute('link', { href: 'skype:marc_godard' });

		expect(editor.getData()).toBe('<p><a href="skype:marc_godard">Call me</a></p>');
		expect(editor.getData()).not.toContain('about:blank');
		await editor.destroy();
	});
});
