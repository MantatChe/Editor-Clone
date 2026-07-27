// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { UnderlineEditing } from '@editor-clone/basic-styles';
import { dispatchCompositionEvent } from './inputevent-helper.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus global row 7836 / reference-editor#6419', () => {
	let domRoot: HTMLDivElement | null = null;

	afterEach(() => {
		domRoot?.remove();
		domRoot = null;
	});

	it('commits IME text once after an underlined space run', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><u>   </u></p>' },
			[Paragraph, UnderlineEditing, Typing],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		dispatchCompositionEvent(domRoot!, 'compositionstart');
		dispatchCompositionEvent(domRoot!, 'compositionupdate', '啊');
		dispatchCompositionEvent(domRoot!, 'compositionend', '啊啊');

		expect(editor.getData()).toBe('<p><u>   啊啊</u></p>');
		expect(editor.getData()).not.toContain('啊啊啊');

		mounted.destroy();
		await editor.destroy();
	});
});
