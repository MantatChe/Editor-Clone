// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { view } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, GeneralHtmlSupport]);
		return editor;
	}
}

describe('reverse row 29687 / tinymce#9556 interactive form controls', () => {
	it('preserves explicitly allowed forms and prevents their editing-view submission', async () => {
		const html =
			'<form class="editcontent" action="https://example.test/save">' +
			'Input: <input class="editcontent" value="test"></form>';
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				allow: [
					{ name: 'form', attributes: ['action'], classes: ['editcontent'] },
					{ name: 'input', attributes: ['value'], classes: ['editcontent'] },
				],
			},
		});

		editor.setData(html);

		expect(editor.getData()).toBe(html);
		const editingRoot = editor.editing.view.getRoot('main')!;
		const raw = editingRoot.getChild(0) as view.RawElement;
		const form = raw._domValue as HTMLFormElement;
		const submit = vi.fn();
		form.addEventListener('submit', submit);
		const event = new SubmitEvent('submit', { bubbles: true, cancelable: true });
		form.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
		expect(submit).toHaveBeenCalledOnce();
		expect(form.querySelector<HTMLInputElement>('input')?.value).toBe('test');

		await editor.destroy();
	});
});
