import { afterEach, describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LinkEditing } from '../../link/src/index.js';
import { dispatchCompositionEvent } from './inputevent-helper.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';

describe('issue corpus row 29966 / tinymce#10434', () => {
	let domRoot: HTMLDivElement | null = null;

	afterEach(() => {
		domRoot?.remove();
		domRoot = null;
	});

	it('commits Chinese IME text after a linked trailing space', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><a href="https://example.com">this is a link </a></p>' },
			[Paragraph, LinkEditing, Typing],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const mounted = mountViewObservers(editor, domRoot);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionupdate', 'ni');
		dispatchCompositionEvent(domRoot, 'compositionend', '你');

		expect(editor.getData()).toContain('this is a link 你');
		mounted.destroy();
		await editor.destroy();
	});
});
