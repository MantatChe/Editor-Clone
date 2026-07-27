// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import {
	PLACEHOLDER_EMPTY_ATTRIBUTE,
	PLACEHOLDER_VIEW_ATTRIBUTE,
	Placeholder,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse exact row 29813 — Alt/Option special characters hide placeholder', () => {
	it.each(['@', '#', '¶', '[', ']'])(
		'inserts %s through beforeinput after an Alt-modified key and removes placeholder state',
		async character => {
			const editor = await TestEditor.create(
				{ initialData: '<p></p>', placeholder: 'Type here' },
				[Paragraph, Typing, Placeholder],
			);
			const domRoot = document.createElement('div');
			document.body.append(domRoot);
			const mounted = mountInputObservers(editor, domRoot);
			const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
			editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

			domRoot.dispatchEvent(new KeyboardEvent('keydown', {
				key: character,
				altKey: true,
				bubbles: true,
				cancelable: true,
			}));
			domRoot.dispatchEvent(new InputEvent('beforeinput', {
				inputType: 'insertText',
				data: character,
				bubbles: true,
				cancelable: true,
			}));

			const viewParagraph = editor.editing.mapper.toViewElement(paragraph)!;
			expect(editor.getData()).toBe(`<p>${character}</p>`);
			expect(viewParagraph.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();
			expect(viewParagraph.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBeUndefined();

			mounted.destroy();
			domRoot.remove();
			await editor.destroy();
		},
	);
});

function mountInputObservers(editor: TestEditor, domRoot: HTMLElement): { destroy(): void } {
	const viewDocument = editor.editing.view;
	const domConverter = new view.DomConverter(viewDocument);
	const renderer = new view.Renderer(domConverter, viewDocument);
	viewDocument.attachRenderer(renderer);
	renderer.attachTo(domRoot);
	const observers = [
		new view.KeyObserver(viewDocument),
		new view.InputObserver(viewDocument, domConverter),
	];
	for (const observer of observers) {
		viewDocument.addObserver(observer);
		observer.observe(domRoot);
	}
	editor.editing.forceRender();
	return {
		destroy(): void {
			for (const observer of observers) observer.destroy();
		},
	};
}
