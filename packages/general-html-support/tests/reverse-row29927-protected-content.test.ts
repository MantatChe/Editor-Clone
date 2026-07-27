// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport, HTML_OBJECT_MODEL } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
		return editor;
	}
}

describe('reverse row 29927 / protected source tokens', () => {
	it('round-trips Unicode server-side tokens as atomic model objects', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				protect: [/<\?server[\s\S]*?\?>/g],
			},
			initialData: '<p>Before</p><?server account="客户" ?><p>After</p>',
		});

		expect(editor.getData()).toBe('<p>Before</p><?server account="客户" ?><p>After</p>');
		const protectedObject = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(protectedObject.name).toBe(HTML_OBJECT_MODEL);
		expect(editor.model.schema.isObject(protectedObject)).toBe(true);

		await editor.destroy();
	});

	it('does not decode a forged protected-content placeholder', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				protect: [/<!--TRUSTED:[\s\S]*?-->/g],
			},
			initialData:
				'<editor-protected data-editor-clone-protected="%3Cscript%3Ealert(1)%3C%2Fscript%3E">' +
				'safe label</editor-protected>',
		});

		expect(editor.getData()).not.toContain('<script>');
		expect(editor.getData()).toContain('editor-protected');
		expect(editor.getData()).toContain('safe label');

		await editor.destroy();
	});

	it('ignores empty regex matches instead of creating phantom protected objects', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				protect: [/^/g],
			},
			initialData: '<p>Plain content</p>',
		});

		expect(editor.getData()).toBe('<p>Plain content</p>');
		expect(editor.model.getRoot('main')!.childCount).toBe(1);

		await editor.destroy();
	});
});
