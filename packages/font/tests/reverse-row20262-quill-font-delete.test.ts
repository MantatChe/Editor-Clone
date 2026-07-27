// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyEditing } from '../src/index.js';
import { TypingTestEditor, Paragraph, Typing, mountViewObservers } from '../../typing/tests/_helpers.js';
import { dispatchInputEvent } from '../../typing/tests/inputevent-helper.js';

describe('reverse row 20262 / slab/quill#919 font after deleting a line', () => {
	let domRoot: HTMLDivElement | null = null;

	afterEach(() => {
		domRoot?.remove();
		domRoot = null;
	});

	it('retains the non-default font on the empty paragraph after deleting its final character', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>first</p><p><span style="font-family: Georgia, serif">second</span></p>' },
			[Paragraph, Typing, FontFamilyEditing],
		);
		const root = editor.model.getRoot('main')!;
		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 'end')));

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);
		for (let i = 0; i < 6; i++) {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
		}

		expect((root.getChild(1) as model.Element).getAttribute('fontFamily')).toBe('Georgia, serif');

		mounted.destroy();
		await editor.destroy();
	});
});
