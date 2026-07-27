// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import type { Editor } from '@editor-clone/core';
import { Enter } from '../../enter/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { FontFamilyEditing, Paragraph, TestEditor } from './_helpers.js';

function mountViewObservers(editor: Editor, domRoot: HTMLElement): { destroy: () => void } {
	const viewDoc = editor.editing.view;
	const domConverter = new view.DomConverter(viewDoc);
	const renderer = new view.Renderer(domConverter, viewDoc);
	viewDoc.attachRenderer(renderer);
	renderer.attachTo(domRoot);

	const observers = [
		new view.KeyObserver(viewDoc),
		new view.CompositionObserver(viewDoc, renderer),
		new view.InputObserver(viewDoc, domConverter),
	];

	for (const obs of observers) {
		viewDoc.addObserver(obs);
		obs.observe(domRoot);
	}

	editor.editing.forceRender();

	return {
		destroy: () => {
			for (const obs of observers) obs.destroy();
		},
	};
}

function dispatchInputEvent(
	target: HTMLElement,
	type: 'beforeinput' | 'input',
	init: { readonly inputType: string; readonly data?: string | null },
): void {
	const event = new InputEvent(type, {
		inputType: init.inputType,
		data: init.data ?? null,
		bubbles: true,
		cancelable: type === 'beforeinput',
	});
	if (event.inputType !== init.inputType) {
		Object.defineProperty(event, 'inputType', { value: init.inputType, configurable: true });
	}
	if (event.data !== (init.data ?? null)) {
		Object.defineProperty(event, 'data', { value: init.data ?? null, configurable: true });
	}
	target.dispatchEvent(event);
}

describe('reverse row 27693 / tinymce#5208 empty block font retention', () => {
	let domRoot: HTMLDivElement | null = null;
	let mount: { destroy: () => void } | null = null;

	afterEach(() => {
		mount?.destroy();
		mount = null;
		domRoot?.remove();
		domRoot = null;
	});

	it('preserves selected font family on an empty paragraph after refocus and uses it for typing', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Line 3</p><p>Other</p>' }, [
			Paragraph,
			Enter,
			Typing,
			FontFamilyEditing,
		]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		mount = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		const line = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(line, 'end')));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);
		const empty = root.getChild(1) as model.Element;
		editor.execute('fontFamily', { value: 'Helvetica' });

		const other = root.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(other, 0));
			writer.removeSelectionAttribute('fontFamily');
		});
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(empty, 0)));
		editor.commands.get('fontFamily')?.refresh();

		expect(editor.commands.get('fontFamily')?.value).toBe('Helvetica');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });
		expect(editor.getData()).toContain('<p><span style="font-family: Helvetica">x</span></p>');

		await editor.destroy();
	});
});
