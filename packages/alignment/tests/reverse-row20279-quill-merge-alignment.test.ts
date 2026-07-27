// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Alignment } from '../src/index.js';
import { TypingTestEditor, Paragraph, Typing, mountViewObservers } from '../../typing/tests/_helpers.js';
import { dispatchInputEvent } from '../../typing/tests/inputevent-helper.js';

describe('reverse row 20279 / slab/quill#942 alignment after Backspace merge', () => {
	let domRoot: HTMLDivElement | null = null;

	afterEach(() => {
		domRoot?.remove();
		domRoot = null;
	});

	it('retains the current centered paragraph alignment when the preceding empty line is deleted', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p></p><p style="text-align:center">abc</p>' },
			[Paragraph, Typing, Alignment],
		);
		const root = editor.model.getRoot('main')!;
		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 0)));

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(root.childCount).toBe(1);
		expect((root.getChild(0) as model.Element).getAttribute('alignment')).toBe('center');

		mounted.destroy();
		await editor.destroy();
	});
});
