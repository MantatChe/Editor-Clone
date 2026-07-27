// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { BoldEditing, ParagraphEditing, TestEditor } from './_helpers.js';

describe('reverse row 20181 / reference-editor#20181', () => {
	it('does not inherit bold through an explicit font-weight:400 span', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p><strong>foo<span style="font-weight:400">bar</span></strong></p>');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const textNodes = [...paragraph.getChildren()].filter((child): child is model.Text => child instanceof model.Text);
		const bar = textNodes.find(text => text.data === 'bar');

		expect(bar).toBeDefined();
		expect(bar!.getAttribute('bold')).not.toBe(true);
		expect(editor.getData()).toContain('bar');
		await editor.destroy();
	});
});
