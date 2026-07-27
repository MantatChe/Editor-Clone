// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { MentionEditing, Paragraph, TestEditor, Typing } from './_helpers.js';

function firstParagraph(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function flushAsync(): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, 0));
}

describe('reverse row 28361 / tinymce#6447 passive scroll listener warning', () => {
	it('uses an explicit passive scroll listener option for contextual mention visibility guards', async () => {
		const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
		const editor = await TestEditor.create(
			{
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const domRoot = document.createElement('div');
		document.body.append(domRoot);
		editor.editing.view.getDomRoot = () => domRoot;
		try {
			editor.setData('<p>@a</p>');
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 2)));

			await flushAsync();
			await flushAsync();

			const scrollCalls = addEventListenerSpy.mock.calls.filter(([type]) => type === 'scroll');
			expect(scrollCalls.some(([, , options]) => isPassiveCaptureScrollOption(options))).toBe(true);
		} finally {
			addEventListenerSpy.mockRestore();
			domRoot.remove();
			await editor.destroy();
		}
	});
});

function isPassiveCaptureScrollOption(options: unknown): boolean {
	return typeof options === 'object' && options !== null && (options as AddEventListenerOptions).passive === true &&
		(options as AddEventListenerOptions).capture === true;
}
