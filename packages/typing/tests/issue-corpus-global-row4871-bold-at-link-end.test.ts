// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { LinkEditing } from '@editor-clone/link';
import { Typing, TypingTestEditor, Paragraph, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';

describe('issue corpus global row 4871 / reference-editor#977', () => {
	it('keeps typed bold text inside the link at its end', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><a href="https://example.test">x</a>y</p>' }, [
			Paragraph,
			LinkEditing,
			BoldEditing,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 1));
			writer.setSelectionAttribute('linkHref', 'https://example.test');
			writer.setSelectionAttribute('bold', true);
		});
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'y' });

		expect(editor.getData()).toContain('>x<strong>y</strong></a>y');
		destroy();
		domRoot.remove();
		await editor.destroy();
	});
});
