// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { Image } from '@editor-clone/image';
import { MountedTestEditor } from '../../packages/image-resize/tests/_helpers.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { findSelectedObject } from '../../packages/typing/src/insertutils.js';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAWElEQVR42u3PQQ0AIBDAMMC/58MCP7KkVbDXdrszp04C+DPgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHgMeAx4DHg+SUwATzNImtWAAAAAElFTkSuQmCC';

function mountFullObservers(editor: MountedTestEditor): () => void {
	const viewDoc = editor.editing.view;
	const domConverter = new view.DomConverter(viewDoc);
	const observers = [
		new view.SelectionObserver(viewDoc, domConverter),
		new view.InputObserver(viewDoc, domConverter),
	];

	for (const obs of observers) {
		viewDoc.addObserver(obs);
		obs.observe(editor.editableElement);
	}

	return () => {
		for (const obs of observers) obs.destroy();
	};
}

describe('widget object typing', () => {
	let editor: MountedTestEditor | null = null;
	let teardownObservers: (() => void) | null = null;

	afterEach(async () => {
		teardownObservers?.();
		teardownObservers = null;
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
	});

	it('replaces a selected block image when insertText fires with object selection held', async () => {
		editor = await MountedTestEditor.create({}, [Paragraph, Image, Typing]);
		teardownObservers = mountFullObservers(editor);

		editor.setData(
			`<p><strong>Lead</strong></p><figure class="image"><img src="${PNG}" alt="probe"></figure><p>tail</p>`,
		);
		editor.editing.forceRender();

		const image = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(image.name).toBe('image');

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(image));
		});
		editor.editing.forceRender();

		expect(findSelectedObject(editor.model.selection, editor.model.schema)).toBe(image);

		editor.editableElement.focus();
		dispatchInputEvent(editor.editableElement, 'beforeinput', {
			inputType: 'insertText',
			data: 'replaced',
		});

		expect(editor.model.selection.getSelectedElement()).toBeNull();
		expect(editor.getData()).not.toContain('<figure');
		expect(editor.getData()).toContain('replaced');
		expect(editor.getData()).not.toContain('probe');
	});

	it('removes a selected block image on deleteContentBackward', async () => {
		editor = await MountedTestEditor.create({}, [Paragraph, Image, Typing]);
		teardownObservers = mountFullObservers(editor);

		editor.setData(`<p>before</p><figure class="image"><img src="${PNG}" alt="probe"></figure><p>after</p>`);
		editor.editing.forceRender();

		const image = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		editor.editing.forceRender();

		editor.editableElement.focus();
		dispatchInputEvent(editor.editableElement, 'beforeinput', {
			inputType: 'deleteContentBackward',
		});

		expect(editor.getData()).toBe(`<p>before</p><p>after</p>`);
	});

	it('replaces a selected inline image in-place without creating a stray paragraph', async () => {
		editor = await MountedTestEditor.create({}, [Paragraph, Image, Typing]);
		teardownObservers = mountFullObservers(editor);

		editor.setData(`<p>before <img src="${PNG}" alt="probe"> after</p>`);
		editor.editing.forceRender();

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inlineImage = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === 'imageInline',
		) as model.Element;
		expect(inlineImage).toBeDefined();

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inlineImage)));
		editor.editing.forceRender();

		editor.editableElement.focus();
		dispatchInputEvent(editor.editableElement, 'beforeinput', {
			inputType: 'insertText',
			data: 'X',
		});

		expect(editor.getData()).toBe('<p>before X after</p>');
		expect(editor.model.getRoot('main')!.childCount).toBe(1);
	});
});
