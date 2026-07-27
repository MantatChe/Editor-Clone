// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { FindAndReplace } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('row 25112 / tinymce#2335 find input prefill', () => {
	it('prefills the find input from the current selected editor text when opened', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		editor.setData('<p>alpha beta gamma</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 10)),
			);
		});

		const form = editor.ui.componentFactory.create('findAndReplace') as {
			element: HTMLElement | null;
			render(): void;
			open(): void;
		};
		form.render();
		document.body.appendChild(form.element!);
		form.open();

		const findInput = form.element!.querySelector<HTMLInputElement>('input[aria-label="Find text"]')!;
		expect(findInput.value).toBe('beta');

		await editor.destroy();
	});
});
