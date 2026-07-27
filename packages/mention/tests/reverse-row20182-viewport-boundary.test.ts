// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { MentionEditing, Paragraph, TestEditor, Typing } from './_helpers.js';

describe('reverse row 20182 / reference-editor#20182', () => {
	afterEach(() => {
		document.body.replaceChildren();
	});

	it('keeps the suggestions panel inside a narrow viewport near the right and bottom edges', async () => {
		const editor = await TestEditor.create(
			{
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const domRoot = document.createElement('div');
		const paragraph = document.createElement('p');
		const text = document.createTextNode('Hello @a');
		paragraph.append(text);
		domRoot.append(paragraph);
		document.body.append(domRoot);
		domRoot.getBoundingClientRect = () =>
			({ top: 0, bottom: 300, left: 0, right: 390, width: 390, height: 300 }) as DOMRect;
		editor.editing.view.getDomRoot = () => domRoot;
		const selectionSpy = vi.spyOn(document, 'getSelection').mockReturnValue({
			rangeCount: 1,
			getRangeAt: () => ({
				commonAncestorContainer: text,
				getBoundingClientRect: () => DOMRect.fromRect({ x: 350, y: 250, width: 0, height: 18 }),
				getClientRects: () => [DOMRect.fromRect({ x: 350, y: 250, width: 0, height: 18 })],
			}),
		} as unknown as Selection);
		const originalWidth = window.innerWidth;
		const originalHeight = window.innerHeight;
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 300 });

		try {
			editor.setData('<p>Hello @a</p>');
			const root = editor.model.getRoot('main')!;
			const block = root.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 8)));
			await new Promise<void>(resolve => setTimeout(resolve, 0));
			await new Promise<void>(resolve => setTimeout(resolve, 0));

			const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
			expect(host).toBeTruthy();
			expect(host?.style.left).toBe('110px');
			expect(host?.style.top).toBe('126px');
		} finally {
			selectionSpy.mockRestore();
			Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
			Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalHeight });
			await editor.destroy();
		}
	});
});
