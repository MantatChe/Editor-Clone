// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyEditing } from '../src/index.js';
import { TypingTestEditor, Paragraph, Typing, mountViewObservers } from '../../typing/tests/_helpers.js';
import { dispatchInputEvent } from '../../typing/tests/inputevent-helper.js';

describe('issue corpus global row 7629 / reference-editor#6211', () => {
	let domRoot: HTMLDivElement | null = null;

	afterEach(() => {
		domRoot?.remove();
		domRoot = null;
	});

	it('preserves font family when native spellcheck replacement replaces a misspelled word', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><span style="font-family: Arial">testting plugin</span></p>' },
			[Paragraph, FontFamilyEditing, Typing],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);

		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 8)));
		});
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertReplacementText', data: 'testing' });

		expect(editor.getData()).toBe('<p><span style="font-family: Arial">testing plugin</span></p>');

		mounted.destroy();
		await editor.destroy();
	});
});
