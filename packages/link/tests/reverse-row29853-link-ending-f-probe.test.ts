// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { Paragraph, type EditorUIHost } from '@editor-clone/paragraph';
import { ComponentFactory } from '@editor-clone/ui';
import { Typing } from '../../typing/src/index.js';
import { Link } from '../src/index.js';

class ProbeUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;
	constructor(locale: Editor['locale']) { this.componentFactory = new ComponentFactory(locale); }
}
class ProbeEditor extends Editor {
	readonly ui: ProbeUI;
	constructor(config: EditorCreateConfig = {}) { super(config); this.ui = new ProbeUI(this.locale); }
	static async create(config: EditorCreateConfig = {}, plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Link, Typing]): Promise<ProbeEditor> {
		const editor = new ProbeEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}
function mountViewObservers(editor: Editor, domRoot: HTMLElement): { destroy: () => void } {
	const viewDoc = editor.editing.view;
	const domConverter = new view.DomConverter(viewDoc);
	const renderer = new view.Renderer(domConverter, viewDoc);
	viewDoc.attachRenderer(renderer);
	renderer.attachTo(domRoot);
	const observers = [new view.KeyObserver(viewDoc), new view.CompositionObserver(viewDoc, renderer), new view.InputObserver(viewDoc, domConverter)];
	for (const obs of observers) { viewDoc.addObserver(obs); obs.observe(domRoot); }
	editor.editing.forceRender();
	return { destroy: () => observers.forEach(obs => obs.destroy()) };
}

describe('reverse worker link probe row 29853', () => {
	it('row 29853 / tinymce#10006: typing F after applying a link ending in F does not corrupt the document', async () => {
		const editor = await ProbeEditor.create();
		editor.setData('<p>LinkF</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));
		editor.execute('link', { href: 'https://example.com/path/F' });
		const domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const event = new InputEvent('beforeinput', { inputType: 'insertText', data: 'F', bubbles: true, cancelable: true });

		domRoot.dispatchEvent(event);

		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toBe('<p><a href="https://example.com/path/F" target="_blank" rel="noopener noreferrer">LinkF</a>F</p>');
		destroy();
		domRoot.remove();
		await editor.destroy();
	});
});
