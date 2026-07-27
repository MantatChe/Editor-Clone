// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { SubscriptEditing, SuperscriptEditing } from './_helpers.js';
import { ParagraphEditing, TestEditor } from './_helpers.js';

describe('reverse row 20000 / reference-editor#20000', () => {
	it('replaces superscript when subscript is applied to the same selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SuperscriptEditing, SubscriptEditing]);
		editor.setData('<p>x</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(paragraph.getChild(0)!)));
		editor.execute('superscript');
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(paragraph.getChild(0)!)));
		editor.execute('subscript');

		const text = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0) as model.Text;
		expect(text.getAttribute('subscript')).toBe(true);
		expect(text.hasAttribute('superscript')).toBe(false);
		expect(editor.getData()).toBe('<p><sub>x</sub></p>');
		await editor.destroy();
	});
});
