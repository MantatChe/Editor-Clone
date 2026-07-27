// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Clipboard } from '../src/index.js';

class TestEditor extends Editor {
	static async create(): Promise<TestEditor> {
		const editor = new TestEditor({
			generalHtmlSupport: { allow: [{ name: 'my-custom-block', attributes: true }] },
		});
		await editor._bootstrap([Paragraph, GeneralHtmlSupport, Clipboard]);
		return editor;
	}
}

describe('issue corpus row 28658 / tinymce#6943 custom wrapper copy', () => {
	it('records that custom wrappers are non-editable objects in this editor', async () => {
		const editor = await TestEditor.create();
		editor.setData('<my-custom-block><p>copy me!</p></my-custom-block>');
		const root = editor.model.getRoot('main')!;
		const wrapper = root.getChild(0) as model.Element;
		expect(wrapper.name).toBe('htmlObject');
		expect(wrapper.childCount).toBe(0);
		expect(editor.getData()).toBe('<my-custom-block><p>copy me!</p></my-custom-block>');
		await editor.destroy();
	});
});
